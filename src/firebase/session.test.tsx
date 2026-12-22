import {act, fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {StrictMode} from 'react'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {SessionProvider, useSession} from './session'

type OnUser = (user: { uid: string } | null) => void

/** what the page asked of Firebase; only the SDK is fake, so auth.ts runs for real */
const sdk = vi.hoisted(() => ({
    listeners: new Set<unknown>(),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
    connect: vi.fn(),
}))
const config = vi.hoisted(() => ({emulated: false, firebaseConfig: {projectId: 'fake'} as object | null}))

vi.mock('./config', () => config)
vi.mock('firebase/app', () => ({initializeApp: () => ({waitsForAuth: false})}))
// As in the SDK, an app that has Auth sends nothing until Auth knows who is signed in.
vi.mock('firebase/auth', () => ({
    getAuth: (app: { waitsForAuth: boolean }) => { app.waitsForAuth = true },
    GoogleAuthProvider: class {
        parameters: unknown
        setCustomParameters(parameters: unknown) { this.parameters = parameters }
    },
    onAuthStateChanged: (_: unknown, listener: unknown) => {
        sdk.connect()
        sdk.listeners.add(listener)
        return () => sdk.listeners.delete(listener)
    },
    signInWithPopup: sdk.signInWithPopup,
    signOut: sdk.signOut,
}))

vi.mock('firebase/firestore/lite', () => ({
    getFirestore: (app: unknown) => app,
    doc: (app: unknown) => app,
    getDoc: (app: { waitsForAuth: boolean }) =>
        app.waitsForAuth ? new Promise(() => {}) : Promise.resolve({exists: () => false}),
}))

const UNREACHABLE = /^Can't reach the service/

let session: ReturnType<typeof useSession>
function Probe() {
    session = useSession()
    return null
}

const listening = () => vi.waitFor(() => expect(sdk.listeners.size).toBe(1))

/** Firebase answers: this person is signed in, or nobody is */
const answer = async (uid: string | null) => {
    await listening()
    act(() => sdk.listeners.forEach((listener) => (listener as OnUser)(uid ? {uid} : null)))
}

const failWith = (code: string) => sdk.signInWithPopup.mockRejectedValue(Object.assign(new Error(code), {code}))

beforeEach(() => {
    window.open = () => null // jsdom has none
    sdk.listeners.clear()
    sdk.signInWithPopup.mockReset()
    sdk.signOut.mockReset().mockResolvedValue(undefined)
    config.firebaseConfig = {projectId: 'fake'}
    history.replaceState(null, '', '#/')
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('useSession', () => {
    const renderProbe = () => render(<SessionProvider><Probe/></SessionProvider>)

    test('is loading until Firebase answers, then follows the user', async () => {
        renderProbe()
        expect(session).toMatchObject({status: 'loading', store: null, uid: null})

        await answer(null)
        expect(session).toMatchObject({status: 'signedOut', uid: null})
        expect(session.store?.getShare).toBeTypeOf('function') // shared plans open without signing in

        const visitorStore = session.store
        await answer('alice')
        expect(session.status).toBe('signedIn')
        expect(session.store).not.toBe(visitorStore)
        expect(session.uid).toBe('alice')

        await answer('bob') // another tab changed the account
        expect(session).toMatchObject({status: 'signedIn', uid: 'bob'})
    })

    test('becomes unavailable after 10 seconds, and recovers when the answer comes late', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        renderProbe()
        await listening()
        act(() => { vi.advanceTimersByTime(9_000) })
        expect(session.status).toBe('loading')
        act(() => { vi.advanceTimersByTime(1_000) })
        expect(session).toMatchObject({status: 'unavailable', store: null})

        await answer('alice')
        expect(session.status).toBe('signedIn')
    })

    test('an answer in time stops the clock', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        renderProbe()
        await answer(null)
        act(() => { vi.advanceTimersByTime(20_000) })
        expect(session.status).toBe('signedOut')
    })

    // Firebase may first wait for a Google script, which can hang where Google is blocked
    test('shared plans can be opened before it is known who is signed in', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        renderProbe()
        expect(session.visitorStore).toBeNull()
        await listening()
        await vi.waitFor(() => expect(session.visitorStore).not.toBeNull())
        expect(session).toMatchObject({status: 'loading', store: null, uid: null})
        await expect(session.visitorStore!.getShare('a')).resolves.toBeNull()

        // it stays the same, so that nothing has to load again
        const {visitorStore} = session
        act(() => { vi.advanceTimersByTime(10_000) })
        expect(session.status).toBe('unavailable')
        expect(session.visitorStore).toBe(visitorStore)
        act(() => session.retry())
        expect(session.visitorStore).toBe(visitorStore)
        await answer('alice')
        expect(session.visitorStore).toBe(visitorStore)
    })

    test('retry connects again', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        renderProbe()
        await listening()
        act(() => { vi.advanceTimersByTime(10_000) })

        act(() => session.retry())
        expect(session.status).toBe('loading')
        await answer(null)
        expect(session.status).toBe('signedOut')
    })

    test('is unavailable at once without a Firebase project, also after retry', async () => {
        config.firebaseConfig = null
        renderProbe()
        expect(session.status).toBe('unavailable')
        act(() => session.retry())
        expect(session.status).toBe('unavailable')
        await expect(session.signIn()).rejects.toMatchObject({kind: 'unreachable'})
    })

    test('is unavailable when connecting fails, and logs why', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {})
        sdk.connect.mockImplementationOnce(() => { throw Object.assign(new Error('Broken.'), {code: 'auth/broken', extra: 'secret'}) })
        renderProbe()
        await vi.waitFor(() => expect(session.status).toBe('unavailable'))
        expect(log.mock.calls).toEqual([['auth/broken', 'Broken.']])
        log.mockRestore()
    })

    test('StrictMode leaves one listener, and unmounting leaves nothing', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        const {unmount} = render(<StrictMode><SessionProvider><Probe/></SessionProvider></StrictMode>)
        await listening()
        unmount()
        expect(sdk.listeners.size).toBe(0)
        expect(vi.getTimerCount()).toBe(0)
    })

    describe('signIn', () => {
        beforeEach(async () => {
            renderProbe()
            await answer(null)
        })

        test('returns true once signed in', async () => {
            sdk.signInWithPopup.mockResolvedValue({})
            await expect(session.signIn()).resolves.toBe(true)
        })

        test('lets people choose the account, as phones are shared', async () => {
            sdk.signInWithPopup.mockResolvedValue({})
            await session.signIn()
            expect(sdk.signInWithPopup.mock.calls[0][1]).toMatchObject({parameters: {prompt: 'select_account'}})
        })

        test.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])(
            '%s returns false without an error', async (code) => {
                failWith(code)
                await expect(session.signIn()).resolves.toBe(false)
            })

        test('a blocked popup gives the popup error', async () => {
            failWith('auth/popup-blocked')
            await expect(session.signIn()).rejects.toMatchObject({kind: 'popup'})
        })

        // Firebase first loads a Google script, which can hang for minutes where Google is blocked
        test('gives up after 10 seconds if the sign-in window never opens', async () => {
            vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
            sdk.signInWithPopup.mockReturnValue(new Promise(() => {}))
            const failed = expect(session.signIn()).rejects.toMatchObject({kind: 'unreachable'})
            await vi.advanceTimersByTimeAsync(10_000)
            await failed
        })

        test('has no time limit once the window is open', async () => {
            vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
            let finish = () => {}
            sdk.signInWithPopup.mockImplementation(() => {
                window.open('about:blank')
                return new Promise<void>((resolve) => { finish = resolve })
            })
            const signedIn = session.signIn()
            await vi.advanceTimersByTimeAsync(300_000)
            finish()
            await expect(signedIn).resolves.toBe(true)
        })

        // there Firebase opens the window by clicking a link, so nobody can tell when it did
        test('has no time limit in an iOS Home Screen app', async () => {
            vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
            vi.stubGlobal('navigator', Object.create(navigator, {standalone: {value: true}}))
            let finish = () => {}
            sdk.signInWithPopup.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
            const signedIn = session.signIn()
            signedIn.catch(() => {}) // looked at below
            await vi.advanceTimersByTimeAsync(300_000)
            finish()
            await expect(signedIn).resolves.toBe(true)
        })

        describe('watches window.open only while it runs', () => {
            const original = vi.fn(() => null)
            beforeEach(() => {
                original.mockClear()
                window.open = original
            })

            test.each([
                ['success', () => sdk.signInWithPopup.mockResolvedValue({})],
                ['cancellation', () => failWith('auth/popup-closed-by-user')],
                ['failure', () => failWith('auth/popup-blocked')],
            ])('and restores it after %s', async (_, prepare) => {
                prepare()
                const signingIn = session.signIn()
                expect(window.open).not.toBe(original)
                window.open('about:blank', 'name')
                expect(original).toHaveBeenCalledExactlyOnceWith('about:blank', 'name')
                await signingIn.catch(() => {})
                expect(window.open).toBe(original)
            })

            test.each([['first', 0], ['second', 1]])('also when two overlap and the %s ends first', async (_, first) => {
                vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
                const finish: (() => void)[] = []
                sdk.signInWithPopup.mockImplementation(() => new Promise<void>((resolve) => { finish.push(resolve) }))
                const calls = [session.signIn(), session.signIn()]

                finish[first]()
                await calls[first]
                window.open('about:blank') // the one still running must notice, or it times out
                await vi.advanceTimersByTimeAsync(20_000)
                finish[1 - first]()
                await expect(calls[1 - first]).resolves.toBe(true)

                expect(original).toHaveBeenCalledTimes(1)
                expect(window.open).toBe(original)
            })
        })
    })
})

describe('the app', () => {
    const starterDay = () => screen.getByRole('heading', {level: 1}).textContent
    const signIn = () => screen.getByRole<HTMLButtonElement>('button', {name: 'Sign in'})

    test('shows the starter plan while Firebase never responds', async () => {
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        render(<App/>)
        const day = starterDay()
        expect(day).toBeTruthy()
        expect(signIn().disabled).toBe(true)

        await listening()
        act(() => { vi.advanceTimersByTime(10_000) })
        expect(starterDay()).toBe(day)
        expect(screen.queryByRole('alert')).toBeNull() // nobody asked for the service yet
    })

    test('signs in and out from the header', async () => {
        render(<App/>)
        await answer(null)
        sdk.signInWithPopup.mockResolvedValue({})
        await userEvent.click(signIn())
        expect(sdk.signInWithPopup).toHaveBeenCalledTimes(1)

        await answer('alice')
        await userEvent.click(screen.getByRole('button', {name: 'Sign out'}))
        expect(sdk.signOut).toHaveBeenCalledTimes(1)
    })

    test('cancelling sign-in shows nothing; a blocked popup and a blocked Google are explained', async () => {
        render(<App/>)
        await answer(null)
        failWith('auth/popup-closed-by-user')
        await userEvent.click(signIn())
        expect(screen.queryByRole('alert')).toBeNull()

        failWith('auth/popup-blocked')
        await userEvent.click(signIn())
        expect((await screen.findByRole('alert')).textContent)
            .toBe('Google sign-in didn\'t open. If you\'re inside another app, open this page in Safari or Chrome.')

        // what Firebase throws when Google's script is blocked
        failWith('auth/internal-error')
        await userEvent.click(signIn())
        await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE))

        // finishing some other way, or trying again, clears it
        await answer('alice')
        expect(screen.queryByRole('alert')).toBeNull()
        await answer(null)
        expect(screen.queryByRole('alert')).toBeNull() // and it does not come back
    })

    test('unreachable is explained when someone tries to sign in, with a retry', async () => {
        // userEvent would wait for the timers that are stopped here
        vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
        render(<App/>)
        await listening()
        act(() => { vi.advanceTimersByTime(10_000) })

        fireEvent.click(signIn())
        expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)

        fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getByRole<HTMLButtonElement>('button', {name: 'Connecting…'}).disabled).toBe(true)
        await listening()
        act(() => { vi.advanceTimersByTime(10_000) })
        expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)

        fireEvent.click(screen.getByRole('button', {name: 'Try again'}))
        await answer(null)
        expect(screen.queryByRole('alert')).toBeNull()
        expect(signIn().disabled).toBe(false)
    })
})

describe('pages and the footer', () => {
    const open = (hash: string) => {
        history.replaceState(null, '', hash)
        render(<App/>)
    }
    const heading = () => screen.getByRole('heading', {level: 1}).textContent
    const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', {name})

    test.each([
        ['#/plans', 'My plans'],
        ['#/edit/a', 'Edit plan'],
        ['#/plan/a', 'Plan'],
        ['#/s/a', 'Shared plan'],
        ['#/about', 'About'],
    ])('%s has the heading "%s"', (hash, text) => {
        open(hash)
        expect(heading()).toBe(text)
    })

    test('the starter plan is at home and at plan/starter', () => {
        open('#/plan/starter')
        expect(screen.getByText('3 days / week')).toBeTruthy()
    })

    test('the footer goes to each page and marks the current one', async () => {
        open('#/')
        expect(button('Home').getAttribute('aria-current')).toBe('page')

        await userEvent.click(button('My plans'))
        expect(location.hash).toBe('#/plans')
        expect(await screen.findByRole('heading', {name: 'My plans'})).toBeTruthy()
        expect(button('My plans').getAttribute('aria-current')).toBe('page')
        expect(button('Edit').disabled).toBe(true) // no plan is open here

        await userEvent.click(button('Home'))
        await userEvent.click(button('Edit'))
        expect(location.hash).toBe('#/edit/starter')
    })

    test('Edit opens the plan on screen', async () => {
        open('#/plan/a')
        await userEvent.click(button('Edit'))
        expect(location.hash).toBe('#/edit/a')
    })
})
