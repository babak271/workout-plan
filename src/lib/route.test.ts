import {act, renderHook} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {parseHash, type Route, toHash} from './route'
import {useRoute} from './useRoute'

const id = '3f2b8c1e-0f4a-4b6d-9a7e-5c1d2e3f4a5b'

const hashes: [string, Route][] = [
    ['#/', {page: 'home'}],
    ['#/plans', {page: 'plans'}],
    ['#/about', {page: 'about'}],
    ['#/plan/starter', {page: 'plan', id: 'starter'}],
    [`#/plan/${id}`, {page: 'plan', id}],
    [`#/edit/${id}`, {page: 'edit', id}],
    [`#/s/${id}`, {page: 'share', shareId: id}],
]

describe('routes', () => {
    test.each(hashes)('%s', (hash, route) => {
        expect(toHash(route)).toBe(hash)
        expect(parseHash(hash)).toEqual(route)
    })

    // an ID goes into a Firestore path, where a slash would name some other document
    test.each(['', '#', '#/nonsense', '#/plan', '#/plan/', '#/plan/a/b', '#/plan/a%2Fb', '#/plans/x', '#/toString'])(
        '"%s" gives home', (hash) => {
            expect(parseHash(hash)).toEqual({page: 'home'})
        })
})

describe('useRoute', () => {
    const confirm = vi.fn<(message?: string) => boolean>()
    const plans: Route = {page: 'plans'}
    const edit: Route = {page: 'edit', id: 'a'}

    /** resolves once the page has handled the hash change that `action` causes */
    const hashChange = (action: () => void) => act(() => new Promise<void>((resolve) => {
        window.addEventListener('hashchange', () => resolve(), {once: true})
        action()
    }))

    beforeEach(async () => {
        vi.stubGlobal('confirm', confirm)
        confirm.mockReset()
        history.replaceState(null, '', '#/plans')
        await hashChange(() => { location.hash = '#/edit/a' })
    })

    // the guard outlives the components that use it
    afterEach(() => {
        renderHook(useRoute).result.current.setGuard(false)
        vi.unstubAllGlobals()
    })

    test('follows go and the address bar, in every component', async () => {
        const one = renderHook(useRoute)
        const two = renderHook(useRoute)
        expect(one.result.current.route).toEqual(edit)

        await hashChange(() => one.result.current.go(plans))
        expect(location.hash).toBe('#/plans')
        expect(two.result.current.route).toEqual(plans)

        await hashChange(() => { location.hash = '#/about' })
        expect(two.result.current.route).toEqual({page: 'about'})
        expect(confirm).not.toHaveBeenCalled()
    })

    test('a declined confirmation keeps the current hash', () => {
        const {result} = renderHook(useRoute)
        confirm.mockReturnValue(false)
        act(() => result.current.setGuard(true))

        act(() => result.current.go(plans))

        expect(confirm).toHaveBeenCalledExactlyOnceWith('Leave without saving?')
        expect(location.hash).toBe('#/edit/a')
        expect(result.current.route).toEqual(edit)
    })

    test('an accepted confirmation leaves, and asks only once', async () => {
        const {result} = renderHook(useRoute)
        confirm.mockReturnValue(true)
        act(() => result.current.setGuard(true))

        await hashChange(() => result.current.go(plans))
        expect(result.current.route).toEqual(plans)
        await hashChange(() => result.current.go({page: 'about'}))
        expect(confirm).toHaveBeenCalledTimes(1)
    })

    test('only an agreed departure is reported', async () => {
        const {result} = renderHook(useRoute)
        const onLeave = vi.fn()
        act(() => result.current.setGuard(true, onLeave))
        confirm.mockReturnValue(false)
        act(() => result.current.go(plans))
        expect(onLeave).not.toHaveBeenCalled()

        confirm.mockReturnValue(true)
        await hashChange(() => history.back())
        expect(onLeave).toHaveBeenCalledTimes(1)

        act(() => result.current.setGuard(true, onLeave))
        act(() => result.current.setGuard(false))
        await hashChange(() => result.current.go({page: 'about'}))
        expect(onLeave).toHaveBeenCalledTimes(1)
    })

    test('the Back button asks too, every time it is declined', async () => {
        const one = renderHook(useRoute)
        renderHook(useRoute) // a second component must not ask a second time
        confirm.mockReturnValue(false)
        act(() => one.result.current.setGuard(true))

        for (const times of [1, 2]) {
            await hashChange(() => history.back())
            expect(confirm).toHaveBeenCalledTimes(times)
            expect(location.hash).toBe('#/edit/a')
            expect(one.result.current.route).toEqual(edit)
        }

        confirm.mockReturnValue(true)
        await hashChange(() => history.back())
        expect(location.hash).toBe('#/plans')
        expect(one.result.current.route).toEqual(plans)
    })

    test('replacing leaves the current page out of the history', async () => {
        const {result} = renderHook(useRoute)
        await hashChange(() => result.current.go({page: 'about'}, {replace: true}))
        expect(result.current.route).toEqual({page: 'about'})
        await hashChange(() => history.back())
        expect(result.current.route).toEqual(plans)
    })

    test('going to the current page does not ask', () => {
        const {result} = renderHook(useRoute)
        act(() => result.current.setGuard(true))
        act(() => result.current.go(edit))
        expect(confirm).not.toHaveBeenCalled()
    })
})
