import {act, cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {ServiceError} from '../firebase/errors'
import {FRESH_MS} from '../lib/kept_plans'
import {loadLibrary} from '../lib/library'
import {starter} from '../starter'
import {memoryStore, resetSession, retry, setSession, signIn, signInGives} from '../test/session'
import type {Plan} from '../types/plan'

vi.mock('../firebase/session', () => import('../test/session'))
vi.mock('../lib/library', async (importOriginal) => ({
    ...await importOriginal<typeof import('../lib/library')>(),
    loadLibrary: vi.fn().mockResolvedValue([]),
}))

const plan = (id: string, name: string): Plan => ({
    id, name, description: '', shareId: null,
    days: [{id: `${id}-1`, name: `${name} day`, info: '', movements: []}],
})

const open = (hash: string) => {
    history.replaceState(null, '', hash)
    render(<App/>)
}
const heading = () => screen.getByRole('heading', {level: 1}).textContent
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', {name})
const starterDay = starter.days[0].name
const unreachable = () => new ServiceError('unreachable')
const UNREACHABLE = /^Can't reach the service/

beforeEach(() => {
    resetSession()
    localStorage.clear()
})

describe('home', () => {
    test('signed out, shows the starter and leads to My plans after signing in', async () => {
        localStorage.setItem('lastPlanId', 'a')
        setSession('signedOut')
        open('#/')
        expect(heading()).toBe(starterDay)

        signInGives(memoryStore())
        await userEvent.click(button('Sign in to make your own'))
        expect(await screen.findByRole('heading', {name: 'My plans'})).toBeTruthy()
    })

    test('cancelling sign-in stays there without an error', async () => {
        setSession('signedOut')
        open('#/')
        await userEvent.click(button('Sign in to make your own'))
        expect(signIn).toHaveBeenCalledTimes(1)
        expect(heading()).toBe(starterDay)
        expect(screen.queryByRole('alert')).toBeNull()
    })

    test('signed in, shows the last opened plan, which Edit then opens', async () => {
        localStorage.setItem('lastPlanId', 'a')
        setSession('signedIn', memoryStore([plan('a', 'Mine')]))
        open('#/')
        expect(await screen.findByRole('heading', {name: 'Mine day'})).toBeTruthy()

        await userEvent.click(button('Edit'))
        expect(location.hash).toBe('#/edit/a')
    })

    test.each([
        ['is gone', memoryStore()],
        ['belongs to someone else', memoryStore([], ['a'])],
    ])('shows the starter without an error if the last plan %s', async (_, store) => {
        localStorage.setItem('lastPlanId', 'a')
        setSession('signedIn', store)
        open('#/')
        await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
        expect(store.get).toHaveBeenCalledWith('a')
        expect(heading()).toBe(starterDay)
        expect(screen.queryByRole('alert')).toBeNull()

        await userEvent.click(button('Edit'))
        expect(location.hash).toBe('#/edit/starter')
    })

    test('a lost connection is explained above the starter, with a retry', async () => {
        localStorage.setItem('lastPlanId', 'a')
        const store = memoryStore([plan('a', 'Mine')])
        store.get.mockRejectedValueOnce(unreachable())
        setSession('signedIn', store)
        open('#/')
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        expect(heading()).toBe(starterDay)

        await userEvent.click(button('Try again'))
        expect(await screen.findByRole('heading', {name: 'Mine day'})).toBeTruthy()
        expect(screen.queryByRole('alert')).toBeNull()
    })

    test('says so if the service cannot be reached and there is a last plan', async () => {
        localStorage.setItem('lastPlanId', 'a')
        setSession('unavailable')
        open('#/')
        expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)
        await userEvent.click(button('Try again'))
        expect(retry).toHaveBeenCalledTimes(1)
    })
})

describe('a plan\'s own page', () => {
    test('offers sign-in, then shows the plan and remembers it', async () => {
        setSession('signedOut')
        open('#/plan/a')
        signInGives(memoryStore([plan('a', 'Mine')]))
        await userEvent.click(within(screen.getByRole('main')).getByRole('button', {name: 'Sign in'}))
        expect(await screen.findByRole('heading', {name: 'Mine day'})).toBeTruthy()
        expect(localStorage.getItem('lastPlanId')).toBe('a')
    })

    test.each(['#/plan/x', '#/edit/x', '#/plan/theirs'])('%s: an unknown plan says so and links home', async (hash) => {
        setSession('signedIn', memoryStore([], ['theirs']))
        open(hash)
        expect(await screen.findByText(/^We can't find this plan/)).toBeTruthy()
        expect(screen.getByRole('link', {name: 'Go to the home page'}).getAttribute('href')).toBe('#/')
        expect(localStorage.getItem('lastPlanId')).toBeNull()
    })

    test('a failure can be retried', async () => {
        const store = memoryStore([plan('a', 'Mine')])
        store.get.mockRejectedValueOnce(unreachable())
        setSession('signedIn', store)
        open('#/plan/a')
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        await userEvent.click(button('Try again'))
        expect(await screen.findByRole('heading', {name: 'Mine day'})).toBeTruthy()
    })
})

describe('My plans', () => {
    test('asks to sign in when signed out', () => {
        setSession('signedOut')
        open('#/plans')
        expect(within(screen.getByRole('main')).getByRole('button', {name: 'Sign in'})).toBeTruthy()
        expect(screen.queryByRole('button', {name: 'New plan'})).toBeNull()
    })

    test('an empty list says so; New plan opens an unsaved draft', async () => {
        const store = memoryStore()
        setSession('signedIn', store)
        open('#/plans')
        expect(await screen.findByText('No plans yet')).toBeTruthy()

        await userEvent.click(button('New plan'))
        expect(await screen.findByRole('textbox', {name: 'Plan name'})).toBeTruthy()
        expect(store.save).not.toHaveBeenCalled()
    })

    test('lists the plans as links', async () => {
        setSession('signedIn', memoryStore([plan('a', 'Mine'), plan('b', 'برنامه من')]))
        open('#/plans')
        expect((await screen.findByRole('link', {name: /Mine/})).getAttribute('href')).toBe('#/plan/a')
        expect(screen.getByText('برنامه من').getAttribute('dir')).toBe('auto')
    })

    test('a cover shows the first drawing of the plan and its number of days', async () => {
        vi.mocked(loadLibrary).mockResolvedValueOnce([
            {id: '0001', title: 'Squat', primary: [], secondary: [], equipment: [], svg: ['svg/a.svg']},
        ])
        const mine = plan('a', 'Mine')
        const exercise = {id: 'e', name: 'Squat', repeat: '', video: null}
        mine.days[0].movements = [{id: 'm', exercises: [{...exercise, libraryId: null}, {...exercise, id: 'f', libraryId: '0001'}]}]
        setSession('signedIn', memoryStore([mine]))
        open('#/plans')
        const cover = (await screen.findByRole('link', {name: /Mine/})).closest('li')!
        await waitFor(() => expect(cover.querySelector('img')?.getAttribute('src')).toBe('/workout-plan/library/svg/a.svg'))
        expect(within(cover).getByText('1 day')).toBeTruthy()
    })

    test('a list that fails to load can be retried', async () => {
        const store = memoryStore([plan('a', 'Mine')])
        store.list.mockRejectedValueOnce(unreachable())
        setSession('signedIn', store)
        open('#/plans')
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        await userEvent.click(button('Try again'))
        expect(await screen.findByRole('link', {name: /Mine/})).toBeTruthy()
    })

    test('Copy the starter plan saves one copy, also after a failure, and opens it in the editor', async () => {
        const store = memoryStore()
        let fail = () => {}
        store.save.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(unreachable()) }))
        setSession('signedIn', store)
        open('#/plans')
        await userEvent.dblClick(button('Copy the starter plan'))
        expect(store.save).toHaveBeenCalledTimes(1)
        await act(async () => fail())
        expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)

        await userEvent.click(button('Copy the starter plan'))
        expect(await screen.findByRole('textbox', {name: 'Plan name'})).toBeTruthy()
        expect(store.save).toHaveBeenCalledTimes(2)
        const [id] = store.saved.keys()
        expect(store.save.mock.calls.map((call) => call[0])).toEqual([id, id])
        expect(location.hash).toBe(`#/edit/${id}`)
        expect(localStorage.getItem('lastPlanId')).toBe(id)
        expect(store.saved.get(id)?.days[0].id).not.toBe(starter.days[0].id)
    })

    test('a copy that failed is not tried again under the same ID for someone else', async () => {
        const alices = memoryStore()
        alices.save.mockRejectedValueOnce(unreachable())
        setSession('signedIn', alices, 'alice')
        open('#/plans')
        await userEvent.click(button('Copy the starter plan'))
        await screen.findByRole('alert')

        const bobs = memoryStore()
        setSession('signedIn', bobs, 'bob')
        expect(screen.queryByRole('alert')).toBeNull() // that was about Alice's copy
        await userEvent.click(button('Copy the starter plan'))
        await screen.findByRole('textbox', {name: 'Plan name'})
        expect(bobs.save).toHaveBeenCalledTimes(1)
        expect(bobs.save.mock.calls[0][0]).not.toBe(alices.save.mock.calls[0][0])
    })

    test('deleting asks first', async () => {
        const store = memoryStore([plan('a', 'Mine'), plan('b', 'Other')])
        setSession('signedIn', store)
        open('#/plans')
        await userEvent.click(await screen.findByRole('button', {name: 'Delete Mine'}))
        const dialog = screen.getByRole('dialog', {name: 'Delete this plan?'})
        expect(within(dialog).getByText('Its share link will stop working too.')).toBeTruthy()
        expect(document.activeElement?.textContent).toBe('Cancel')

        await userEvent.click(within(dialog).getByRole('button', {name: 'Cancel'}))
        expect(store.remove).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(button('Delete Mine'))

        await userEvent.click(button('Delete Mine'))
        await userEvent.click(button('Delete'))
        await waitFor(() => expect(screen.queryByRole('link', {name: /Mine/})).toBeNull())
        expect(store.remove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({id: 'a'}))
        expect(screen.getByRole('link', {name: /Other/})).toBeTruthy()
        expect(document.activeElement).toBe(screen.getByRole('heading', {level: 1}))
    })

    test('a failed delete keeps the plan and says why', async () => {
        const store = memoryStore([plan('a', 'Mine')])
        store.remove.mockRejectedValueOnce(unreachable())
        setSession('signedIn', store)
        open('#/plans')
        await userEvent.click(await screen.findByRole('button', {name: 'Delete Mine'}))
        await userEvent.click(button('Delete'))
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        expect(screen.getByRole('link', {name: /Mine/})).toBeTruthy()
    })
})

describe('plans kept on this device', () => {
    const visit = async (hash: string) => {
        cleanup()
        open(hash)
        await act(async () => {})
    }

    test('open without asking again, until Refresh', async () => {
        const store = memoryStore([plan('a', 'Mine')])
        setSession('signedIn', store)
        open('#/plans')
        await screen.findByRole('link', {name: /Mine/})

        await visit('#/plan/a')
        expect(heading()).toBe('Mine day')
        await visit('#/')
        expect(heading()).toBe('Mine day')
        await visit('#/plans')
        expect(store.list).toHaveBeenCalledTimes(1)
        expect(store.get).not.toHaveBeenCalled()

        store.saved.set('a', plan('a', 'Changed'))
        await userEvent.click(button('Refresh'))
        expect(await screen.findByRole('link', {name: /Changed/})).toBeTruthy()
        store.saved.set('a', plan('a', 'Again'))
        await userEvent.click(button('Refresh'))
        expect(await screen.findByRole('link', {name: /Again/})).toBeTruthy()
        expect(store.list).toHaveBeenCalledTimes(3)
    })

    test('the editor starts from the plan as it is stored now', async () => {
        const store = memoryStore([plan('a', 'Mine')])
        setSession('signedIn', store)
        await visit('#/plan/a')
        store.saved.set('a', plan('a', 'Changed'))
        await visit('#/edit/a')
        expect(screen.getByRole<HTMLInputElement>('textbox', {name: 'Plan name'}).value).toBe('Changed')
    })

    test.each(['loading', 'unavailable'] as const)('open while the service is %s, but cannot be changed', async (status) => {
        setSession('signedIn', memoryStore([plan('a', 'Mine')]))
        await visit('#/plans')
        await visit('#/plan/a')
        setSession(status)
        await visit('#/')
        expect(heading()).toBe('Mine day')
        expect(button('Share').disabled).toBe(true)
        expect(screen.queryByRole('alert')).toBeNull()

        await visit('#/plans')
        expect(screen.getByRole('link', {name: /Mine/})).toBeTruthy()
        expect(button('New plan').disabled).toBe(true)
        expect(button('Delete Mine').disabled).toBe(true)
    })

    test('old ones are shown while they are read again, and stay if that fails', async () => {
        vi.useFakeTimers({toFake: ['Date']})
        try {
            const store = memoryStore([plan('a', 'Mine')])
            setSession('signedIn', store)
            await visit('#/plans')
            vi.setSystemTime(Date.now() + FRESH_MS)
            store.get.mockRejectedValueOnce(unreachable())
            await visit('#/plan/a')
            expect(store.get).toHaveBeenCalledTimes(1)
            expect(heading()).toBe('Mine day')

            store.list.mockRejectedValueOnce(unreachable())
            await visit('#/plans')
            expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)
            expect(screen.getByRole('link', {name: /Mine/})).toBeTruthy()

            store.saved.clear() // deleted on another device
            await visit('#/plan/a')
            expect(screen.getByText(/^We can't find this plan/)).toBeTruthy()
        } finally {
            vi.useRealTimers()
        }
    })

    test('are gone after signing out, and not shown to someone else', async () => {
        setSession('signedIn', memoryStore([plan('a', 'Mine')]))
        await visit('#/plans')
        setSession('signedIn', memoryStore(), 'bob')
        await act(async () => {})
        expect(screen.queryByRole('link', {name: /Mine/})).toBeNull()

        setSession('signedIn', memoryStore([plan('a', 'Mine')]))
        await visit('#/plans')
        setSession('signedOut')
        expect(screen.queryByRole('link', {name: /Mine/})).toBeNull()
        setSession('unavailable')
        expect(screen.queryByRole('link', {name: /Mine/})).toBeNull()
    })
})

describe('Duplicate', () => {
    test('saves a copy under the next name and opens it in the editor', async () => {
        const store = memoryStore([plan('a', 'Week 1')])
        setSession('signedIn', store)
        open('#/plans')
        store.save.mockRejectedValueOnce(unreachable())
        await userEvent.click(await screen.findByRole('button', {name: 'Duplicate Week 1'}))
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        await userEvent.click(button('Duplicate Week 1'))

        expect((await screen.findByRole<HTMLInputElement>('textbox', {name: 'Plan name'})).value).toBe('Week 2')
        const [first, second] = store.save.mock.calls
        expect(second[0]).toBe(first[0]) // the retry cannot make a second copy
        expect(second[0]).not.toBe('a')
        expect(location.hash).toBe(`#/edit/${second[0]}`)
        expect(store.saved.get('a')?.name).toBe('Week 1')
    })
})
