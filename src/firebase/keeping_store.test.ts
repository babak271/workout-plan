import {act, renderHook} from '@testing-library/react'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import {FRESH_MS, isListFresh, isPlanFresh, keepPlansOf, keptPlans, useKeptPlans} from '../lib/kept_plans'
import {memoryStore} from '../test/session'
import type {Plan} from '../types/plan'
import {ServiceError} from './errors'
import {keepingStore} from './keeping_store'

const plan = (id: string, name = id): Plan => ({id, name, description: '', shareId: null, days: []})
const names = () => keptPlans()?.plans.map(({name}) => name)
/** as a component does, which notices changes from outside the page */
const listen = () => renderHook(useKeptPlans).unmount
/** forgets what is in memory, as closing the page does */
const reopen = () => act(() => { window.dispatchEvent(new StorageEvent('storage', {key: null})) })

beforeEach(() => {
    vi.useRealTimers()
    keepPlansOf(null)
    keepPlansOf('alice')
})

describe('keepingStore', () => {
    test('keeps the list, and every plan in it, for an hour', async () => {
        vi.useFakeTimers({toFake: ['Date']})
        const store = keepingStore(memoryStore([plan('a'), plan('b')]), 'alice')
        expect(isListFresh()).toBe(false)
        await store.list()
        expect(names()).toEqual(['a', 'b'])
        expect([isListFresh(), isPlanFresh('b')]).toEqual([true, true])

        vi.setSystemTime(Date.now() + FRESH_MS)
        expect([isListFresh(), isPlanFresh('b')]).toEqual([false, false])
        expect(names()).toEqual(['a', 'b'])
    })

    test('a time in the future is not fresh', async () => {
        vi.useFakeTimers({toFake: ['Date']})
        await keepingStore(memoryStore([plan('a')]), 'alice').list()
        vi.setSystemTime(Date.now() - 1000)
        expect(isListFresh()).toBe(false)
    })

    test('a saved plan comes first, and a deleted one goes', async () => {
        const store = keepingStore(memoryStore([plan('a'), plan('b')]), 'alice')
        await store.list()
        await store.save('b', plan('b', 'B'))
        expect(names()).toEqual(['B', 'a'])
        await store.remove(plan('a'))
        expect(names()).toEqual(['B'])
        expect(isListFresh()).toBe(true)
    })

    test('a plan deleted on another device goes once that is known', async () => {
        const service = memoryStore([plan('a')])
        const store = keepingStore(service, 'alice')
        await store.list()
        service.saved.clear()
        await store.get('a')
        expect(names()).toEqual([])
    })

    test('after a failed save or a conflict the plan is read again', async () => {
        const service = memoryStore([plan('a')])
        const store = keepingStore(service, 'alice')
        await store.list()
        service.save.mockRejectedValueOnce(new ServiceError('unreachable'))
        await expect(store.save('a', plan('a', 'A'))).rejects.toThrow()
        expect([names(), isPlanFresh('a'), isListFresh()]).toEqual([['a'], false, false])

        await store.list()
        expect(await store.save('a', plan('a', 'A'), [])).not.toBeNull()
        expect([names(), isPlanFresh('a')]).toEqual([['a'], false])
    })

    test('an answer from before a write is not kept', async () => {
        const service = memoryStore([plan('a')])
        const store = keepingStore(service, 'alice')
        await store.list()
        let answer = null as unknown as (plans: Plan[]) => void
        service.list.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
        const listing = store.list()
        await store.remove(plan('a'))
        answer([plan('a')])
        await listing
        expect(names()).toEqual([])
    })

    test('an answer for someone who has signed out is not kept', async () => {
        const store = keepingStore(memoryStore([plan('a')]), 'alice')
        keepPlansOf(null)
        await store.list()
        expect(keptPlans()).toBeNull()
        keepPlansOf('bob')
        await store.list()
        expect(names()).toEqual([])
    })
})

describe('on the device', () => {
    test('plans are still there when the page opens again, until sign-out', async () => {
        await keepingStore(memoryStore([plan('a')]), 'alice').list()
        const stop = listen()
        reopen()
        expect(names()).toEqual(['a'])
        expect(isListFresh()).toBe(true)

        keepPlansOf(null)
        expect(localStorage.getItem('plans')).toBeNull()
        stop()
    })

    test.each(['{', '[]', '{"ownerUid":"alice","plans":[{"id":"a"}],"checked":{},"listed":1}'])(
        'ignores what cannot be read: %s', (text) => {
            const stop = listen()
            localStorage.setItem('plans', text)
            reopen()
            expect(keptPlans()).toBeNull()
            stop()
        })

    test('without storage they are kept until the page closes', async () => {
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
        await keepingStore(memoryStore([plan('a')]), 'alice').list()
        setItem.mockRestore()
        expect(names()).toEqual(['a'])
        expect(localStorage.getItem('plans')).toBeNull() // and nothing old stays behind
    })
})
