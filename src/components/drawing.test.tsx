import {act, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {type LibraryExercise, loadLibrary, loadSteps} from '../lib/library'
import {Drawing} from './drawing'
import ImageWithModal from './image_with_modal'

// only the two downloads are replaced
vi.mock('../lib/library', async (importOriginal) => ({
    ...await importOriginal<typeof import('../lib/library')>(),
    loadLibrary: vi.fn(),
    loadSteps: vi.fn(),
}))

const entry = (id: string, svg: string[]): LibraryExercise => ({
    id, title: `Title ${id}`, primary: ['gastrocnemius'], secondary: ['soleus', 'quadriceps'], equipment: [], svg,
})

const library = [entry('0001', ['svg/a.svg', 'svg/b.svg']), entry('0244', ['svg/only.svg'])]

const shown = () => screen.getByRole('img').getAttribute('src')
const loaded = () => act(async () => {})
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms))

beforeEach(() => {
    vi.mocked(loadLibrary).mockResolvedValue(library)
    vi.mocked(loadSteps).mockResolvedValue(['Stand up.', 'Sit down.'])
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('Drawing', () => {
    test('shows a lazily loaded drawing with each muscle named once', async () => {
        render(<Drawing libraryId="0001"/>)
        await loaded()

        expect(shown()).toBe('/workout-plan/library/svg/a.svg')
        expect(screen.getByRole('img').getAttribute('alt')).toBe('Title 0001')
        expect(screen.getByRole('img').getAttribute('loading')).toBe('lazy')
        expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Calves', 'Quads'])
    })

    test('swaps between the two drawings every second', async () => {
        vi.useFakeTimers()
        render(<Drawing libraryId="0001"/>)
        await loaded()

        await wait(1000)
        expect(shown()).toBe('/workout-plan/library/svg/b.svg')
        await wait(1000)
        expect(shown()).toBe('/workout-plan/library/svg/a.svg')
    })

    test('stays on the first drawing when reduced motion is asked for', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({matches: query === '(prefers-reduced-motion: reduce)'}))
        vi.useFakeTimers()
        render(<Drawing libraryId="0001"/>)
        await loaded()

        await wait(1000)

        expect(shown()).toBe('/workout-plan/library/svg/a.svg')
    })

    test('does not animate a single drawing', async () => {
        vi.useFakeTimers()
        const {container} = render(<Drawing libraryId="0244"/>)
        await loaded()

        expect(vi.getTimerCount()).toBe(0)
        expect(container.querySelectorAll('img')).toHaveLength(1)
    })

    test('shows nothing when the library fails to load', async () => {
        vi.mocked(loadLibrary).mockRejectedValue(new Error('offline'))
        const {container} = render(<Drawing libraryId="0001" onClick={() => {}} buttonLabel="Open"/>)
        await loaded()

        expect(container.innerHTML).toBe('')
    })
})

describe('the picture popup', () => {
    const open = async () => {
        const view = render(<ImageWithModal libraryId="0001" name="Squat"/>)
        await userEvent.click(await screen.findByRole('button', {name: 'Show how to do Squat'}))
        return view
    }

    test('is a dialog named after the exercise, with the drawing and its steps', async () => {
        await open()

        const dialog = screen.getByRole('dialog', {name: 'Squat'})
        expect(dialog.getAttribute('aria-modal')).toBe('true')
        expect(await within(dialog).findByRole('img', {name: 'Title 0001'})).toBeTruthy()
        expect((await screen.findByText('Sit down.')).closest('ol')).not.toBeNull()
        expect(loadSteps).toHaveBeenCalledWith('0001')
    })

    test('takes focus, keeps it, and gives it back when closed with Escape', async () => {
        await open()
        const close = screen.getByRole('button', {name: 'Close'})
        expect(document.activeElement).toBe(close)
        expect(document.body.classList.contains('overflow-hidden')).toBe(true)

        await userEvent.tab()
        expect(document.activeElement).toBe(close)

        await userEvent.keyboard('{Escape}')

        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(screen.getByRole('button', {name: 'Show how to do Squat'}))
        expect(document.body.classList.contains('overflow-hidden')).toBe(false)
    })

    test('closes on a click outside, not inside', async () => {
        await open()
        const dialog = screen.getByRole('dialog')

        await userEvent.click(dialog)
        expect(screen.queryByRole('dialog')).not.toBeNull()

        await userEvent.click(dialog.parentElement!)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    test('restores scrolling when removed while open', async () => {
        const view = await open()

        view.unmount()

        expect(document.body.classList.contains('overflow-hidden')).toBe(false)
    })
})
