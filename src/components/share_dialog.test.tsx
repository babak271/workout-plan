import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, type MockInstance, test, vi} from 'vitest'
import App from '../App'
import {ServiceError} from '../firebase/errors'
import {memoryStore, resetSession, setSession} from '../test/session'
import type {Plan} from '../types/plan'

vi.mock('../firebase/session', () => import('../test/session'))

const plan = (shareId: string | null = null): Plan => ({
    id: 'a', name: 'Mine', description: '', shareId,
    days: [{id: 'd1', name: 'Legs', info: '', movements: []}],
})
const LINK = `${location.origin}/workout-plan/#/s/`
const BEFORE = 'People with the link will see the plan as it is now. Later edits aren\'t shared until you update the link.'
const AFTER = 'People with the link see the plan as it was when you last shared it. To share later edits, tap Update shared version.'
const UNREACHABLE = /^Can't reach the service/
const unreachable = () => new ServiceError('unreachable')

let user: ReturnType<typeof userEvent.setup>
let writeText: MockInstance<Clipboard['writeText']>

const dialog = () => within(screen.getByRole('dialog', {name: 'Share this plan'}))
const button = (name: string) => dialog().getByRole<HTMLButtonElement>('button', {name})
const buttons = () => dialog().getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
const click = (name: string) => user.click(button(name))
const link = () => dialog().queryByRole<HTMLInputElement>('textbox', {name: 'Link'})
const status = () => dialog().getByRole('status').textContent
const open = (hash: string) => {
    history.replaceState(null, '', hash)
    render(<App/>)
}

/** The dialog of the plan above, once it has read the plan */
async function openDialog(store = memoryStore([plan()])) {
    setSession('signedIn', store)
    open('#/plan/a')
    await user.click(await screen.findByRole('button', {name: 'Share'}))
    await waitFor(() => expect(dialog().queryByText('Loading…')).toBeNull())
    return store
}

beforeEach(() => {
    resetSession()
    localStorage.clear()
    user = userEvent.setup() // brings a clipboard
    writeText = vi.spyOn(navigator.clipboard, 'writeText')
})

afterEach(() => { Reflect.deleteProperty(navigator, 'share') })

const setNavigatorShare = (share: () => Promise<void>) =>
    Object.defineProperty(navigator, 'share', {value: share, configurable: true})

describe('the Share button', () => {
    test('is on a saved plan at home too', async () => {
        localStorage.setItem('lastPlanId', 'a')
        setSession('signedIn', memoryStore([plan()]))
        open('#/')
        expect(await screen.findByRole('button', {name: 'Share'})).toBeTruthy()
    })

    test('is on a plan without days', async () => {
        setSession('signedIn', memoryStore([{...plan(), days: []}]))
        open('#/plan/a')
        expect(await screen.findByRole('button', {name: 'Share'})).toBeTruthy()
    })

    test.each(['#/', '#/plan/starter'])('is not on the starter plan at %s', (hash) => {
        setSession('signedIn')
        open(hash)
        expect(screen.getByText('3 days / week')).toBeTruthy()
        expect(screen.queryByRole('button', {name: 'Share'})).toBeNull()
    })
})

test('creates the link only when asked, and then shows it', async () => {
    const store = await openDialog()
    expect(store.share).not.toHaveBeenCalled()
    expect(link()).toBeNull()
    expect(dialog().getByText(BEFORE)).toBeTruthy()
    expect(buttons()).toEqual(['Close', 'Create link'])

    await click('Create link')
    expect(link()?.value).toBe(`${LINK}link-1`)
    expect(link()?.readOnly).toBe(true)
    expect(dialog().getByText(AFTER)).toBeTruthy()
    expect(dialog().queryByText(BEFORE)).toBeNull()
    expect(document.activeElement).toBe(link())
    expect(buttons()).toEqual(['Close', 'Copy', 'Update shared version', 'Stop sharing'])
})

test('names the plan', async () => {
    await openDialog(memoryStore([{...plan(), name: 'برنامه من'}]))
    expect(dialog().getByText('برنامه من').getAttribute('dir')).toBe('auto')
})

test('two quick taps create the link once', async () => {
    const store = await openDialog()
    let finish = () => {}
    store.share.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve('x') }))
    await user.dblClick(button('Create link'))
    await act(async () => finish())
    expect(link()?.value).toBe(`${LINK}x`)
    expect(store.share).toHaveBeenCalledTimes(1)
})

test('shares the plan as it is stored when the dialog opens', async () => {
    const store = memoryStore([plan()])
    setSession('signedIn', store)
    open('#/plan/a')
    const share = await screen.findByRole('button', {name: 'Share'})
    store.saved.set('a', {...plan(), name: 'Edited on another phone'})
    await user.click(share)
    await user.click(await screen.findByRole('button', {name: 'Create link'}))
    expect(store.share).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({name: 'Edited on another phone'}))
})

test('a plan that cannot be read can be tried again', async () => {
    const store = memoryStore([plan()])
    setSession('signedIn', store)
    open('#/plan/a')
    const share = await screen.findByRole('button', {name: 'Share'})
    store.get.mockRejectedValueOnce(unreachable())
    await user.click(share)
    expect((await dialog().findByRole('alert')).textContent).toMatch(UNREACHABLE)
    await click('Try again')
    expect(await dialog().findByRole('button', {name: 'Create link'})).toBeTruthy()
})

test('a plan that was deleted elsewhere cannot be shared', async () => {
    const store = memoryStore([plan()])
    setSession('signedIn', store)
    open('#/plan/a')
    const share = await screen.findByRole('button', {name: 'Share'})
    store.saved.clear()
    await user.click(share)
    expect(await dialog().findByText(/^We can't find this plan/)).toBeTruthy()
    expect(buttons()).toEqual(['Close'])
})

describe('a plan that is already shared', () => {
    test('shows its link and can be updated', async () => {
        const store = await openDialog(memoryStore([plan('old')]))
        expect(link()?.value).toBe(`${LINK}old`)
        expect(dialog().getByText(AFTER)).toBeTruthy()
        expect(store.share).not.toHaveBeenCalled()

        await click('Update shared version')
        expect(store.share).toHaveBeenCalledTimes(1)
        expect(status()).toBe('The shared version is up to date.')
        expect(link()?.value).toBe(`${LINK}old`)
    })

    test('stops being shared without another question; sharing again makes a new link', async () => {
        const store = await openDialog(memoryStore([plan('old')]))
        await click('Stop sharing')
        expect(store.unshare).toHaveBeenCalledTimes(1)
        expect(status()).toBe('The link no longer works.')
        expect(link()).toBeNull()
        expect(dialog().getByText(BEFORE)).toBeTruthy()
        expect(dialog().queryByText(AFTER)).toBeNull()
        expect(buttons()).toEqual(['Close', 'Create link'])
        expect(document.activeElement).toBe(button('Create link'))

        await click('Create link')
        expect(link()?.value).toBe(`${LINK}link-1`)
        expect(status()).toBe('')
    })

    test('is not shared again by an update after it was stopped on another device', async () => {
        const store = await openDialog(memoryStore([plan('old')]))
        store.saved.set('a', plan())
        await click('Update shared version')
        expect(status()).toBe('Sharing was stopped on another device.')
        expect(link()).toBeNull()
        expect(dialog().getByText(BEFORE)).toBeTruthy()
        expect(buttons()).toEqual(['Close', 'Create link'])
        expect(store.shares.size).toBe(0)

        await click('Create link')
        expect(link()?.value).toBe(`${LINK}link-1`)
    })

    test('says so if an update finds another link', async () => {
        const store = await openDialog(memoryStore([plan('old')]))
        store.saved.set('a', plan('new'))
        await click('Update shared version')
        expect(link()?.value).toBe(`${LINK}new`)
        expect(status()).toBe('The link was replaced on another device. This is the new one, and it is up to date.')
    })
})

describe('Stop sharing', () => {
    /** Taps it, and returns what makes the request fail. */
    async function stopPending(store = memoryStore([plan('old')])) {
        let fail: (error: Error) => void = () => {}
        store.unshare.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
        await openDialog(store)
        await click('Stop sharing')
        return (error: Error) => act(async () => fail(error))
    }

    test.each([
        ['the close button', () => click('Close')],
        ['Escape', () => user.keyboard('{Escape}')],
        ['a tap outside', () => user.click(screen.getByRole('dialog').parentElement!)],
    ])('cannot be left with %s before it is known whether it worked', async (_, close) => {
        const fail = await stopPending()
        expect(status()).toBe('Stopping…')
        expect(button('Copy').disabled).toBe(true) // the link may be about to go
        await close()
        expect(status()).toBe('Stopping…')

        await fail(unreachable())
        expect(dialog().getByRole('alert').textContent).toMatch(UNREACHABLE)
        expect(status()).toBe('The link may still work.')
        expect(link()?.value).toBe(`${LINK}old`)
        expect(button('Stop sharing').disabled).toBe(false)

        await close()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    test('says that the link still works when it was refused', async () => {
        const fail = await stopPending()
        await fail(new ServiceError('quota'))
        expect(dialog().getByRole('alert').textContent).toMatch(/free limit/)
        expect(status()).toBe('The link still works.')
        expect(button('Stop sharing').disabled).toBe(false)
    })

    test.each([
        ['no permission', new ServiceError('unknown', {code: 'permission-denied'}), 'The link still works.'],
        ['an unclear failure, which may have come after it worked', new ServiceError('unknown'), 'The link may still work.'],
    ])('after %s', async (_, error, text) => {
        const fail = await stopPending()
        await fail(error)
        expect(status()).toBe(text)
    })

    test('does not claim that after an earlier attempt that timed out, which may have worked', async () => {
        const store = memoryStore([plan('old')])
        const fail = await stopPending(store)
        await fail(unreachable())
        store.unshare.mockRejectedValueOnce(new ServiceError('quota'))
        await click('Stop sharing')
        expect(status()).toBe('The link may still work.')
    })

    test('an attempt that timed out but worked is not blamed on another device', async () => {
        const store = memoryStore([plan('old')])
        const fail = await stopPending(store)
        store.saved.set('a', plan())
        await fail(unreachable())
        await click('Update shared version')
        expect(status()).toBe('The link no longer works.')
        expect(buttons()).toEqual(['Close', 'Create link'])
    })
})

test.each([
    ['creating', null, 'Create link'],
    ['updating', 'old', 'Update shared version'],
])('the dialog can be closed while %s', async (_, shareId, name) => {
    const store = memoryStore([plan(shareId)])
    store.share.mockReturnValueOnce(new Promise(() => {}))
    await openDialog(store)
    await click(name)
    await click('Close')
    expect(screen.queryByRole('dialog')).toBeNull()
})

describe('when creating the link fails', () => {
    test('after a timeout the link may exist all the same, so it can also be stopped', async () => {
        const store = memoryStore([plan()])
        store.share.mockRejectedValueOnce(unreachable())
        await openDialog(store)
        await click('Create link')
        expect(dialog().getByRole('alert').textContent).toMatch(UNREACHABLE)
        expect(buttons()).toEqual(['Close', 'Try again', 'Stop sharing'])

        await click('Stop sharing')
        expect(store.unshare).toHaveBeenCalledTimes(1)
        expect(dialog().queryByRole('alert')).toBeNull()
        expect(status()).toBe('The link no longer works.')
        expect(buttons()).toEqual(['Close', 'Create link'])
    })

    test('trying again shows the link', async () => {
        const store = memoryStore([plan()])
        store.share.mockRejectedValueOnce(unreachable())
        await openDialog(store)
        await click('Create link')
        await click('Try again')
        expect(link()?.value).toBe(`${LINK}link-1`)
        expect(dialog().queryByRole('alert')).toBeNull()
    })

    test('for another reason, there is no link to stop', async () => {
        const store = memoryStore([plan()])
        store.share.mockRejectedValueOnce(new ServiceError('quota'))
        await openDialog(store)
        await click('Create link')
        expect(dialog().getByRole('alert').textContent).toMatch(/free limit/)
        expect(buttons()).toEqual(['Close', 'Try again'])
    })
})

describe('Copy', () => {
    test('confirms', async () => {
        await openDialog(memoryStore([plan('old')]))
        await click('Copy')
        expect(writeText).toHaveBeenCalledExactlyOnceWith(`${LINK}old`)
        expect(status()).toBe('Link copied')
    })

    test('if refused, selects the link to copy by hand', async () => {
        writeText.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
        await openDialog(memoryStore([plan('old')]))
        await click('Copy')
        expect(status()).toBe('Copying didn\'t work. Copy the selected link yourself.')
        const field = link()!
        expect(field.disabled).toBe(false)
        expect(document.activeElement).toBe(field)
        expect(field.value.slice(field.selectionStart!, field.selectionEnd!)).toBe(`${LINK}old`)
    })

    test('works the same without a clipboard, as on a plain-http address', async () => {
        await openDialog(memoryStore([plan('old')]))
        vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(undefined as unknown as Clipboard)
        await click('Copy')
        expect(status()).toMatch(/^Copying didn't work/)
        vi.restoreAllMocks()
    })
})

describe('Send', () => {
    test('opens the phone\'s share sheet with the link', async () => {
        const share = vi.fn().mockResolvedValue(undefined)
        setNavigatorShare(share)
        await openDialog(memoryStore([plan('old')]))
        await click('Send')
        expect(share).toHaveBeenCalledExactlyOnceWith({title: 'Mine', url: `${LINK}old`})
        expect(status()).toBe('')
    })

    test.each([
        ['closing the sheet is not an error', 'AbortError', ''],
        ['a sheet that does not open is explained', 'NotAllowedError', 'Sending didn\'t work. Copy the link instead.'],
    ])('%s', async (_, name, text) => {
        setNavigatorShare(vi.fn().mockRejectedValue(new DOMException('', name)))
        await openDialog(memoryStore([plan('old')]))
        await click('Send')
        expect(status()).toBe(text)
        expect(dialog().queryByRole('alert')).toBeNull()
    })
})

test('closes when someone else signs in', async () => {
    await openDialog(memoryStore([plan('old')]))
    setSession('signedIn', memoryStore([], ['a']), 'bob')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByText(/^We can't find this plan/)).toBeTruthy()
})
