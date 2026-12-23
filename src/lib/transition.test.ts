import {afterEach, expect, test, vi} from 'vitest'
import {withTransition} from './transition'

afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'startViewTransition')
})

test('without support the change is made at once', () => {
    const change = vi.fn()
    withTransition('day', change)
    expect(change).toHaveBeenCalledTimes(1)
})

test('with reduced motion nothing is animated', () => {
    const start = vi.fn()
    Object.assign(document, {startViewTransition: start})
    vi.stubGlobal('matchMedia', () => ({matches: true}))
    const change = vi.fn()
    withTransition('day', change)
    expect(change).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
})

test('otherwise the browser animates it, and the kind is there for the styles until it ends', async () => {
    let update = async () => {}
    let end = () => {}
    const finished = new Promise<void>((resolve) => { end = resolve })
    Object.assign(document, {startViewTransition: (callback: typeof update) => {
        update = callback
        return {finished, ready: Promise.resolve()}
    }})
    const change = vi.fn()
    withTransition('day', change)
    expect(document.documentElement.dataset.transition).toBe('day')
    await update()
    expect(change).toHaveBeenCalledTimes(1)
    end()
    await vi.waitFor(() => expect(document.documentElement.dataset.transition).toBeUndefined())
})
