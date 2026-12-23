import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {ServiceError} from '../firebase/errors'
import {parseContent} from '../lib/plan'
import {memoryStore, resetSession, retry, setSession, setVisitorStore, signIn, signInGives} from '../test/session'
import type {PlanContent} from '../types/plan'

vi.mock('../firebase/session', () => import('../test/session'))

const video = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
const shared: PlanContent = {
    name: 'Summer plan', description: 'Three days at home',
    days: [{
        id: 'd1', name: 'Legs', info: '',
        movements: [{id: 'm1', exercises: [{id: 'e1', name: 'Squat', repeat: '3×10', libraryId: null, video}]}],
    }],
}
const UNREACHABLE = /^Can't reach the service/
const unreachable = () => new ServiceError('unreachable')

let visitor: ReturnType<typeof memoryStore>
const open = (hash = '#/s/x') => {
    history.replaceState(null, '', hash)
    render(<App/>)
}
const main = () => within(screen.getByRole('main'))
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', {name})
const saveButton = () => button('Save to my plans')
const day = () => screen.findByRole('heading', {name: 'Legs'})
const homeLink = () => screen.getByRole('link', {name: 'Go to the home page'}).getAttribute('href')

beforeEach(() => {
    resetSession()
    localStorage.clear()
    visitor = memoryStore()
    visitor.shares.set('x', shared)
    setVisitorStore(visitor)
})

describe('a shared plan', () => {
    test('shows its name and days to a signed-out visitor, who can save but not edit it', async () => {
        setSession('signedOut')
        open()
        expect(await day()).toBeTruthy()
        const title = screen.getByRole('heading', {level: 1}) // the only one
        expect(title.textContent).toBe('Summer plan')
        expect(title.getAttribute('dir')).toBe('auto')
        expect(title.nextElementSibling?.textContent).toBe('Three days at home')
        expect(title.nextElementSibling?.getAttribute('dir')).toBe('auto')
        expect(screen.getByRole('heading', {name: 'Legs', level: 2})).toBeTruthy()
        expect(main().getByRole('button', {name: 'Squat'})).toBeTruthy()
        expect(saveButton().disabled).toBe(false)
        expect(button('Edit').disabled).toBe(true)
        expect(main().queryByRole('button', {name: 'Share'})).toBeNull()
        expect(signIn).not.toHaveBeenCalled()
        expect(localStorage.getItem('lastPlanId')).toBeNull() // it is not one of theirs
    })

    // it can take long to find out where Google is blocked
    test('shows before it is known who is signed in, and does not load again afterwards', async () => {
        open()
        expect(await day()).toBeTruthy()
        expect(saveButton().disabled).toBe(true)

        setSession('unavailable')
        expect(screen.getByRole('heading', {name: 'Legs'})).toBeTruthy()
        expect(screen.queryByRole('alert')).toBeNull()
        await userEvent.click(saveButton())
        expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)

        setSession('signedIn')
        expect(screen.getByRole('heading', {name: 'Legs'})).toBeTruthy()
        expect(saveButton().disabled).toBe(false)
        expect(visitor.getShare).toHaveBeenCalledTimes(1)
    })

    test('shows what a stranger wrote as plain text, and only allowed videos', async () => {
        const html = '<img src=x onerror=alert(1)>'
        const exercises = ['javascript:alert(1)', 'https://example.com/embed/AQjvdYAM7Q8', video]
            .map((url, i) => ({id: `e${i}`, name: html, repeat: html, libraryId: '../../x', video: url}))
        const raw = {name: html, description: html, days: [{id: 'd', name: html, info: html, movements: [{id: 'm', exercises}]}]}
        visitor.getShare.mockResolvedValue(parseContent(raw)) // as the real store does
        open()
        await waitFor(() => expect(screen.getAllByRole('heading').map((h) => h.textContent).slice(0, 2)).toEqual([html, html]))
        const page = screen.getByRole('main')
        expect([...page.querySelectorAll('img')].map((img) => img.src)).toEqual(['https://i.ytimg.com/vi/AQjvdYAM7Q8/mqdefault.jpg'])

        await userEvent.click(within(main().getByRole('listitem')).getByRole('button'))
        expect([...document.querySelectorAll('iframe')].map((frame) => frame.src)).toEqual([video])
    })

    test('without a name still has a heading', async () => {
        visitor.shares.set('x', {...shared, name: ' '})
        open()
        await day()
        expect(screen.getAllByRole('heading')[0].textContent).toBe('Shared plan')
    })
})

describe('without a plan to show', () => {
    test('a missing share says so and links home', async () => {
        open('#/s/gone')
        expect(await screen.findByText('This plan is no longer shared')).toBeTruthy()
        expect(homeLink()).toBe('#/')
        expect(screen.queryByRole('button', {name: 'Save to my plans'})).toBeNull()
    })

    test('a malformed share says so and links home', async () => {
        visitor.getShare.mockRejectedValue(new ServiceError('invalid'))
        open()
        expect((await screen.findByRole('alert')).textContent).toBe('This plan can\'t be opened.')
        expect(homeLink()).toBe('#/')
        expect(screen.queryByRole('button', {name: 'Try again'})).toBeNull() // it will not get better
    })

    test('an unreachable service says so and can be tried again', async () => {
        visitor.getShare.mockRejectedValueOnce(unreachable())
        open()
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        await userEvent.click(button('Try again'))
        expect(await day()).toBeTruthy()
    })

    test('the same if Firebase itself did not load', async () => {
        setVisitorStore(null)
        open()
        expect(main().getByRole('status').textContent).toBe('Loading…')
        setSession('unavailable')
        expect(screen.getByRole('alert').textContent).toMatch(UNREACHABLE)
        await userEvent.click(button('Try again'))
        expect(retry).toHaveBeenCalledTimes(1)
        setVisitorStore(visitor)
        expect(await day()).toBeTruthy()
    })
})

describe('Save to my plans', () => {
    test('signed out, signs in, saves one copy with its own ids and opens it', async () => {
        setSession('signedOut')
        open()
        await day()
        const store = memoryStore()
        signInGives(store)
        await userEvent.dblClick(saveButton())
        await waitFor(() => expect(location.hash).toMatch(/^#\/plan\//))

        expect(store.save).toHaveBeenCalledTimes(1)
        const [[id, copy]] = store.saved
        expect(location.hash).toBe(`#/plan/${id}`)
        expect(localStorage.getItem('lastPlanId')).toBe(id)
        expect(await day()).toBeTruthy()
        expect(button('Edit').disabled).toBe(false)

        expect(copy).toMatchObject({name: 'Summer plan', shareId: null, days: [{name: 'Legs'}]})
        const {id: dayId, movements: [movement]} = copy.days[0]
        const ids = [id, dayId, movement.id, movement.exercises[0].id]
        expect(new Set([...ids, 'x', 'd1', 'm1', 'e1']).size).toBe(8)
        expect(movement.exercises[0]).toMatchObject({name: 'Squat', repeat: '3×10', video})
    })

    test('two quick clicks save once', async () => {
        const store = memoryStore()
        let finish = () => {}
        store.save.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve(null) }))
        setSession('signedIn', store)
        open()
        await day()
        await userEvent.dblClick(saveButton())
        expect(button('Saving…').disabled).toBe(true)
        await act(async () => finish())
        expect(store.save).toHaveBeenCalledTimes(1)
    })

    test('two sign-ins at once save once', async () => {
        const finish: ((signedIn: boolean) => void)[] = []
        signIn.mockImplementation(() => new Promise((resolve) => { finish.push(resolve) }))
        setSession('signedOut')
        open()
        await day()
        await userEvent.dblClick(saveButton())
        expect(finish).toHaveLength(2)

        const store = memoryStore()
        store.save.mockReturnValue(new Promise(() => {}))
        setSession('signedIn', store)
        for (const resolve of finish) await act(async () => resolve(true))
        expect(store.save).toHaveBeenCalledTimes(1)
    })

    test('the owner gets a copy too', async () => {
        const store = memoryStore([{...shared, id: 'a', shareId: 'x'}])
        setSession('signedIn', store)
        open()
        await day()
        await userEvent.click(saveButton())
        await waitFor(() => expect(store.saved.size).toBe(2))
        expect(store.saved.get('a')).toEqual({...shared, id: 'a', shareId: 'x'})
    })

    test('cancelling sign-in stays there, and saves nothing for who signs in later', async () => {
        setSession('signedOut')
        open()
        await day()
        await userEvent.click(saveButton())
        expect(signIn).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('alert')).toBeNull()

        const store = memoryStore()
        setSession('signedIn', store)
        await act(async () => {})
        expect(store.save).not.toHaveBeenCalled()
        expect(location.hash).toBe('#/s/x')
        expect(saveButton().disabled).toBe(false)
    })

    test('says to use another browser where Google refuses to sign in', async () => {
        setSession('signedOut')
        signIn.mockRejectedValue(new ServiceError('popup'))
        open()
        await day()
        await userEvent.click(saveButton())
        expect((await screen.findByRole('alert')).textContent).toMatch(/open this page in Safari or Chrome/)
    })

    test('trying again after a failure saves the same copy', async () => {
        const store = memoryStore()
        store.save.mockRejectedValueOnce(unreachable())
        setSession('signedIn', store)
        open()
        await day()
        await userEvent.click(saveButton())
        expect((await screen.findByRole('alert')).textContent).toMatch(UNREACHABLE)
        await userEvent.click(saveButton())
        await waitFor(() => expect(store.saved.size).toBe(1))
        expect(store.save.mock.calls[1]).toEqual(store.save.mock.calls[0])
    })

    test('a copy that failed gets another ID for someone else', async () => {
        const alices = memoryStore()
        alices.save.mockRejectedValueOnce(unreachable())
        setSession('signedIn', alices, 'alice')
        open()
        await day()
        await userEvent.click(saveButton())
        await screen.findByRole('alert')

        const bobs = memoryStore()
        setSession('signedIn', bobs, 'bob')
        expect(screen.queryByRole('alert')).toBeNull()
        await userEvent.click(saveButton())
        await waitFor(() => expect(bobs.saved.size).toBe(1))
        expect(bobs.save.mock.calls[0][0]).not.toBe(alices.save.mock.calls[0][0])
    })

    test.each([
        ['success', (resolve: () => void) => resolve()],
        ['failure', (_: () => void, reject: (error: Error) => void) => reject(unreachable())],
    ])('a %s that comes after someone else signed in does not concern them', async (_, answer) => {
        const store = memoryStore()
        let finish = () => {}
        store.save.mockImplementationOnce(() => new Promise((resolve, reject) => {
            finish = () => answer(() => resolve(null), reject)
        }))
        setSession('signedIn', store, 'alice')
        open()
        await day()
        await userEvent.click(saveButton())
        setSession('signedIn', memoryStore(), 'bob')
        await act(async () => finish())
        expect(location.hash).toBe('#/s/x')
        expect(localStorage.getItem('lastPlanId')).toBeNull()
        expect(screen.queryByRole('alert')).toBeNull()
        expect(saveButton().disabled).toBe(false)
    })
})

test('another link starts afresh', async () => {
    visitor.shares.set('y', {...shared, name: 'Winter plan'})
    setSession('signedIn')
    open()
    expect(await screen.findByRole('heading', {name: 'Summer plan'})).toBeTruthy()
    act(() => { location.hash = '#/s/y' })
    expect(await screen.findByRole('heading', {name: 'Winter plan'})).toBeTruthy()
    expect(screen.queryByRole('heading', {name: 'Summer plan'})).toBeNull()
})
