import {act, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {type LibraryExercise, loadLibrary} from '../lib/library'
import {LibraryDrawing, Muscles} from './drawing'

// only the download is replaced
vi.mock('../lib/library', async (importOriginal) => ({
    ...await importOriginal<typeof import('../lib/library')>(),
    loadLibrary: vi.fn(),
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
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('Drawing', () => {
    test('shows a lazily loaded drawing', async () => {
        render(<LibraryDrawing libraryId="0001" className=""/>)
        await loaded()

        expect(shown()).toBe('/workout-plan/library/svg/a.svg')
        expect(screen.getByRole('img').getAttribute('alt')).toBe('Title 0001')
        expect(screen.getByRole('img').getAttribute('loading')).toBe('lazy')
    })

    test('swaps between the two drawings every second', async () => {
        vi.useFakeTimers()
        render(<LibraryDrawing libraryId="0001" moving className=""/>)
        await loaded()

        await wait(1000)
        expect(shown()).toBe('/workout-plan/library/svg/b.svg')
        await wait(1000)
        expect(shown()).toBe('/workout-plan/library/svg/a.svg')
    })

    test('stays on the first drawing when reduced motion is asked for', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({matches: query === '(prefers-reduced-motion: reduce)'}))
        vi.useFakeTimers()
        render(<LibraryDrawing libraryId="0001" moving className=""/>)
        await loaded()

        await wait(1000)

        expect(shown()).toBe('/workout-plan/library/svg/a.svg')
    })

    test('does not animate a single drawing', async () => {
        vi.useFakeTimers()
        const {container} = render(<LibraryDrawing libraryId="0244" moving className=""/>)
        await loaded()

        expect(vi.getTimerCount()).toBe(0)
        expect(container.querySelectorAll('img')).toHaveLength(1)
    })

    test('does not move in a list', async () => {
        vi.useFakeTimers()
        render(<LibraryDrawing libraryId="0001" className=""/>)
        await loaded()

        expect(vi.getTimerCount()).toBe(0)
    })

    test('says nothing where it only decorates', async () => {
        const {container} = render(<LibraryDrawing libraryId="0001" decorative className=""/>)
        await loaded()

        expect(container.querySelector('img')?.getAttribute('alt')).toBe('')
    })

    test('shows nothing when the library fails to load', async () => {
        vi.mocked(loadLibrary).mockRejectedValue(new Error('offline'))
        const {container} = render(<LibraryDrawing libraryId="0001" className=""/>)
        await loaded()

        expect(container.innerHTML).toBe('')
    })
})

test('Muscles names each muscle once', () => {
    render(<Muscles entry={library[0]}/>)
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Calves', 'Quads'])
})
