import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {REMEMBER_MS} from '../lib/last_day'
import {type LibraryExercise, loadLibrary, loadSteps} from '../lib/library'
import {memoryStore, resetSession, setSession, setVisitorStore} from '../test/session'
import type {Day, Exercise, PlanContent} from '../types/plan'
import {PlanView} from './PlanPage'

vi.mock('../firebase/session', () => import('../test/session'))
// only the two downloads are replaced
vi.mock('../lib/library', async (importOriginal) => ({
    ...await importOriginal<typeof import('../lib/library')>(),
    loadLibrary: vi.fn(),
    loadSteps: vi.fn(),
}))

const drawn: LibraryExercise = {
    id: '0001', title: 'Barbell Squat', primary: ['quadriceps'], secondary: [], equipment: [], svg: ['svg/a.svg', 'svg/b.svg'],
}

beforeEach(() => {
    vi.mocked(loadLibrary).mockResolvedValue([drawn])
    vi.mocked(loadSteps).mockResolvedValue(['Stand up.', 'Sit down.'])
})

afterEach(() => { vi.unstubAllGlobals() })

const exercise = (over: Partial<Exercise> = {}): Exercise =>
    ({id: 'e1', name: 'Squat', repeat: '3×10', libraryId: null, video: null, ...over})

const day = (name: string, ...movements: Exercise[][]): Day => ({
    id: name,
    name,
    info: `About ${name}`,
    movements: movements.map((exercises, i) => ({id: `${name}-${i}`, exercises})),
})

const plan = (...days: Day[]): PlanContent => ({name: 'Test', description: '', days})

const heading = () => screen.getByRole('heading', {level: 1}).textContent

describe('PlanView', () => {
    test('shows the selected day\'s name and the real day count', async () => {
        render(<PlanView content={plan(day('Day1'), day('Day2'), day('Day3'))}/>)
        expect(heading()).toBe('Day1')
        expect(screen.getByText('3 days / week')).toBeTruthy()

        await userEvent.click(screen.getByRole('button', {name: 'Day2'}))

        expect(heading()).toBe('Day2')
        expect(screen.getByText('About Day2')).toBeTruthy()
        expect(screen.getByRole('button', {name: 'Day2'}).getAttribute('aria-pressed')).toBe('true')
    })

    test('counts one day in the singular', () => {
        render(<PlanView content={plan(day('Day1'))}/>)
        expect(screen.getByText('1 day / week')).toBeTruthy()
    })

    test('more than 7 days are not days of a week', () => {
        const days = (count: number) => Array.from({length: count}, (_, i) => day(`Day${i}`))
        const {rerender} = render(<PlanView content={plan(...days(7))}/>)
        expect(screen.getByText('7 days / week')).toBeTruthy()
        rerender(<PlanView content={plan(...days(14))}/>)
        expect(screen.getByText('14 days')).toBeTruthy()
    })

    test('falls back to the first day when the selected one disappears', async () => {
        const {rerender} = render(<PlanView content={plan(day('Day1'), day('Day2'))}/>)
        await userEvent.click(screen.getByRole('button', {name: 'Day2'}))

        rerender(<PlanView content={plan(day('Day1'))}/>)

        expect(heading()).toBe('Day1')
    })

    test('labels a movement with two exercises as Combo', () => {
        const pair = [exercise({name: 'Fly'}), exercise({id: 'e2', name: 'Push-Up', repeat: '12'})]
        render(<PlanView content={plan(day('Day1', [exercise()], pair))}/>)

        expect(screen.getAllByText('Combo')).toHaveLength(1)
        const headings = screen.getAllByRole('heading', {level: 2}).map((h) => h.textContent)
        expect(headings).toEqual(['Squat', 'Fly & Push-Up'])
        expect(screen.getByText('12')).toBeTruthy()
    })

    test('shows "No exercises yet" for an empty day', () => {
        render(<PlanView content={plan(day('Day1'))}/>)
        expect(screen.getByText('No exercises yet')).toBeTruthy()
    })

    test('skips a movement without exercises', () => {
        render(<PlanView content={plan(day('Day1', [], [exercise()]))}/>)
        expect(screen.getAllByRole('listitem')).toHaveLength(1)
        expect(screen.queryByText('No exercises yet')).toBeNull()
    })

    test('treats a day of only empty movements as empty', () => {
        render(<PlanView content={plan(day('Day1', [], []))}/>)
        expect(screen.getByText('No exercises yet')).toBeTruthy()
        expect(screen.queryByRole('listitem')).toBeNull()
    })

    test('has a button for each of 14 days, named after the day', async () => {
        const days = Array.from({length: 14}, (_, i) => day(`Day${i + 1}`))
        render(<PlanView content={plan(...days)}/>)
        expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(days.map((_, i) => String(i + 1)))
        await userEvent.click(screen.getByRole('button', {name: 'Day14'}))
        expect(heading()).toBe('Day14')
    })

    test('a day without a name is called by its number', () => {
        render(<PlanView content={plan(day('Day1'), {...day('x'), name: ' '})}/>)
        expect(screen.getByRole('button', {name: 'Day 2'})).toBeTruthy()
    })

    test('shows a note in brackets apart from the sets, and what both halves of a combo say once', () => {
        const pair = ['e1', 'e2'].map((id) => exercise({id, repeat: '3×15 (slowly)'}))
        render(<PlanView content={plan(day('Day1', pair))}/>)
        expect(screen.getByText('3×15')).toBeTruthy()
        expect(screen.getByText('slowly')).toBeTruthy()
    })

    test('a combo has a line for each exercise, and reps that differ are beside their own', () => {
        const pair = [exercise({name: 'Fly', repeat: '3×10'}), exercise({id: 'e2', name: 'Push-Up', repeat: '3×20'})]
        render(<PlanView content={plan(day('Day1', pair))}/>)
        const lines = [...screen.getByRole('listitem').querySelectorAll<HTMLElement>('[data-exercise]')]
        const line = (name: string) => within(lines.find((l) => l.textContent?.includes(name))!)
        expect(line('Fly').getByText('1')).toBeTruthy()
        expect(line('Fly').getByText('3×10')).toBeTruthy()
        expect(line('Push-Up').getByText('2')).toBeTruthy()
        expect(line('Push-Up').getByText('3×20')).toBeTruthy()
    })

    test('says "This plan has no days yet" for days: []', () => {
        render(<PlanView content={plan()}/>)
        expect(screen.getByText('This plan has no days yet')).toBeTruthy()
    })

    // jsdom does not compute dir="auto". A browser skips <bdi> and children with their own dir
    // when working it out, so the first name has to be the text's own.
    test('a combo takes its direction from the first name and isolates the others', () => {
        const names = ['اسکوات', 'Fly', 'پرس سینه']
        const combo = names.map((name, i) => exercise({id: `e${i}`, name}))
        render(<PlanView content={plan(day('Day1', combo))}/>)

        const title = within(screen.getByRole('heading', {level: 2})).getByRole('button')
        expect(title.getAttribute('dir')).toBe('auto')
        const text = title.firstElementChild!
        expect(text.firstChild?.nodeType).toBe(Node.TEXT_NODE)
        expect(text.firstChild?.textContent).toBe('اسکوات')
        expect([...text.children].map((c) => [c.tagName, c.textContent])).toEqual([['BDI', 'Fly'], ['BDI', 'پرس سینه']])
        expect(title.textContent).toBe('اسکوات & Fly & پرس سینه')
    })

    test('user text has dir="auto"', () => {
        const persian = exercise({name: 'پرس سینه', repeat: 'تا ناتوانی'})
        render(<PlanView content={plan(day('روز اول', [persian]))}/>)

        for (const text of ['پرس سینه', 'تا ناتوانی', 'About روز اول']) {
            expect(screen.getByText(text).getAttribute('dir'), text).toBe('auto')
        }
        expect(screen.getByRole('heading', {level: 1}).getAttribute('dir')).toBe('auto')
        expect(screen.getByRole('button', {name: 'روز اول'}).textContent).toBe('۱')
        expect(screen.getByRole('listitem').getAttribute('dir')).toBe('rtl')
        expect(screen.getByRole('button', {name: 'روز اول'}).closest('[dir=rtl]')).toBeTruthy()
    })
})

const YOUTUBE = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
const APARAT = 'https://www.aparat.com/video/video/embed/videohash/b25kv00/vt/frame'

describe('the picture in a row', () => {
    const picture = (over: Partial<Exercise>) => {
        render(<PlanView content={plan(day('Day1', [exercise(over)]))}/>)
        return screen.getByRole('listitem')
    }

    test('is the drawing, also if there is a video', async () => {
        const row = picture({libraryId: '0001', video: YOUTUBE})
        await waitFor(() => expect(row.querySelector('img')?.getAttribute('src')).toBe('/workout-plan/library/svg/a.svg'))
    })

    test('is YouTube\'s picture of the video, or a tile if that does not load', () => {
        const row = picture({video: YOUTUBE})
        const still = row.querySelector('img')!
        expect(still.getAttribute('src')).toBe('https://i.ytimg.com/vi/AQjvdYAM7Q8/mqdefault.jpg')
        fireEvent.error(still)
        expect(row.querySelector('img')).toBeNull()
        expect(row.querySelector('svg')).toBeTruthy()
    })

    test('is there for every exercise of a combo, in order', async () => {
        const combo = [
            exercise({name: 'Fly', video: YOUTUBE}),
            exercise({id: 'e2', name: 'Squat', libraryId: '0001'}),
            exercise({id: 'e3', name: 'Dip', video: APARAT}),
        ]
        render(<PlanView content={plan(day('Day1', combo))}/>)
        const [fly, squat, dip] = screen.getByRole('listitem').querySelectorAll('[data-exercise]')
        expect(fly.querySelector('img')?.getAttribute('src')).toBe('https://i.ytimg.com/vi/AQjvdYAM7Q8/mqdefault.jpg')
        await waitFor(() => expect(squat.querySelector('img')?.getAttribute('src')).toBe('/workout-plan/library/svg/a.svg'))
        expect(dip.querySelector('svg')).toBeTruthy()
    })

    test('is a tile for Aparat, and nothing for a video that is not allowed', () => {
        expect(picture({video: APARAT}).querySelector('svg')).toBeTruthy()
        render(<PlanView content={plan(day('Day1', [exercise({video: 'https://example.com/embed/AQjvdYAM7Q8'})]))}/>)
        expect(screen.getAllByRole('listitem')[1].querySelector('svg')).toBeNull()
    })
})

describe('an open exercise on a phone', () => {
    const full = exercise({libraryId: '0001', video: YOUTUBE})
    const openIt = async (...exercises: Exercise[]) => {
        const view = render(<PlanView content={plan(day('Day1', exercises))}/>)
        await userEvent.click(within(screen.getByRole('listitem')).getByRole('button'))
        return view
    }
    const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    test('is a page named after it, with its drawing, sets, muscles, video and steps', async () => {
        await openIt(full)
        const page = within(screen.getByRole('dialog', {name: 'Squat'}))
        expect(await page.findByRole('img', {name: 'Barbell Squat'})).toBeTruthy()
        expect(page.getByText('3×10')).toBeTruthy()
        expect(page.getByText('Quads')).toBeTruthy()
        const frame = page.getByTitle('Squat video')
        expect(frame.getAttribute('src')).toBe(YOUTUBE)
        expect(frame.getAttribute('loading')).toBe('lazy')
        expect((await page.findByText('Sit down.')).closest('ol')).not.toBeNull()
    })

    test('has its own instructions in place of the library\'s, also without a picture', async () => {
        await openIt({...full, instructions: '۱. بایست\n۲. بنشین'}, exercise({id: 'e2', name: 'Fly', instructions: 'Slowly.'}))
        const list = (await screen.findByText('بنشین')).closest('ol')!
        expect(list.dir).toBe('rtl')
        expect([...list.children].map((li) => li.textContent)).toEqual(['بایست', 'بنشین'])
        expect(screen.getByText('Slowly.').tagName).toBe('P')
        expect(screen.queryByText('Sit down.')).toBeNull()
    })

    test('loads no player before it is opened, and none for a video that is not allowed', async () => {
        const {container} = render(<PlanView content={plan(day('Day1', [full]))}/>)
        expect(container.querySelector('iframe')).toBeNull()
        container.remove()
        await openIt(exercise({video: 'https://example.com/embed/AQjvdYAM7Q8'}))
        expect(document.querySelector('iframe')).toBeNull()
    })

    test('has every exercise of a combo', async () => {
        await openIt(exercise({name: 'Fly'}), exercise({id: 'e2', name: 'Push-Up'}))
        const page = within(screen.getByRole('dialog', {name: 'Fly & Push-Up'}))
        expect(page.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Fly', 'Push-Up'])
    })

    test('has the drawings of a combo together at the top, before any steps', async () => {
        vi.mocked(loadLibrary).mockResolvedValue([drawn, {...drawn, id: '0002', title: 'Lunge'}])
        await openIt(exercise({name: 'Fly', libraryId: '0001', repeat: '4×10'}), exercise({id: 'e2', name: 'Push-Up', libraryId: '0002'}))
        const page = within(screen.getByRole('dialog'))
        const second = await page.findByRole('img', {name: 'Lunge'})
        expect(page.getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Barbell Squat', 'Lunge'])
        const firstName = page.getByRole('heading', {name: 'Fly'})
        expect(second.compareDocumentPosition(firstName) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(page.getAllByText('4×10')).toHaveLength(1)
    })

    test('is closed by the Back button, on the same page', async () => {
        history.replaceState(null, '', '#/plan/a')
        await openIt(full)
        history.back()
        await closed()
        expect(location.hash).toBe('#/plan/a')
    })

    test('closing it leaves nothing behind for the Back button', async () => {
        history.replaceState(null, '', '#/plan/a')
        await openIt(full)
        expect(history.state).toEqual({movement: 'Day1-0'})
        await userEvent.click(screen.getByRole('button', {name: 'Close'}))
        await closed()
        await waitFor(() => expect(history.state).toBeNull())
    })

    test('is closed by the first Back after a reload that left an open one in the history', async () => {
        history.replaceState(null, '', '#/plan/a')
        history.pushState({movement: 'old'}, '')
        await openIt(full)
        history.back()
        await closed()
    })

    test('is closed by Back after going forward to one that was closed', async () => {
        history.replaceState(null, '', '#/plan/a')
        await openIt(full)
        await userEvent.click(screen.getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(history.state).toBeNull())
        const arrived = new Promise((resolve) => window.addEventListener('popstate', resolve, {once: true}))
        history.forward()
        await act(async () => { await arrived })
        await userEvent.click(within(screen.getByRole('listitem')).getByRole('button'))
        history.back()
        await closed()
    })

    test('lets the keyboard into its video, and back to its start afterwards', async () => {
        await openIt(full)
        const close = screen.getByRole('button', {name: 'Close'})
        const video = screen.getByTitle('Squat video')
        expect(fireEvent.keyDown(close, {key: 'Tab'})).toBe(true) // left to the browser
        fireEvent.keyDown(close, {key: 'Tab', shiftKey: true})
        expect(document.activeElement).toBe(video)
        // what the browser goes to after the video
        const after = [...screen.getByRole('dialog').querySelectorAll<HTMLElement>('[tabindex="0"]')].pop()!
        expect(video.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        act(() => after.focus())
        expect(document.activeElement).toBe(close)
    })

    test('takes focus, keeps it, and gives it back when closed with Escape', async () => {
        await openIt(exercise())
        const close = screen.getByRole('button', {name: 'Close'})
        expect(document.activeElement).toBe(close)
        expect(document.body.classList.contains('overflow-hidden')).toBe(true)
        await userEvent.tab()
        expect(document.activeElement).toBe(close)

        await userEvent.keyboard('{Escape}')
        await closed()
        expect(document.activeElement?.textContent).toBe('Squat')
        expect(document.body.classList.contains('overflow-hidden')).toBe(false)
    })

    test('restores scrolling when removed while open', async () => {
        const view = await openIt(full)
        view.unmount()
        expect(document.body.classList.contains('overflow-hidden')).toBe(false)
    })
})

describe('going through the exercises on a phone', () => {
    const three = plan(day('Day1', ...['Squat', 'Fly', 'Dip'].map((name, i) => [exercise({id: `e${i}`, name})])))
    const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', {name})
    const click = (name: string) => userEvent.click(button(name))

    test('Next and Previous show the neighbours, and stop at the ends', async () => {
        render(<PlanView content={three}/>)
        await click('Squat')
        expect(button('Previous').disabled).toBe(true)
        await click('Next')
        expect(screen.getByRole('dialog', {name: 'Fly'})).toBeTruthy()
        expect(screen.getByRole('status').textContent).toBe('Fly, 2 of 3')
        await click('Next')
        expect(button('Next').disabled).toBe(true)
        expect(document.activeElement).toBe(button('Close'))
        await click('Previous')
        expect(screen.getByRole('dialog', {name: 'Fly'})).toBeTruthy()
    })

    test('one Back returns to the list, at the exercise last seen', async () => {
        history.replaceState(null, '', '#/plan/a')
        render(<PlanView content={three}/>)
        await click('Squat')
        await click('Next')
        history.back()
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(location.hash).toBe('#/plan/a')
        expect(document.activeElement).toBe(button('Fly'))
    })

    test('the screen stays on while one is open', async () => {
        const release = vi.fn(async () => {})
        const request = vi.fn(async () => ({release}))
        vi.stubGlobal('navigator', Object.create(navigator, {wakeLock: {value: {request}}}))
        render(<PlanView content={three}/>)
        expect(request).not.toHaveBeenCalled()
        await click('Squat')
        await click('Next')
        expect(request).toHaveBeenCalledTimes(1)
        document.dispatchEvent(new Event('visibilitychange')) // back from another app
        expect(request).toHaveBeenCalledTimes(2)
        await click('Close')
        await waitFor(() => expect(release).toHaveBeenCalled())
    })
})

describe('swiping between days on a phone', () => {
    const swipe = (from: [number, number], to: [number, number]) => {
        const target = screen.getByText(/^About/)
        const touch = ([clientX, clientY]: [number, number]) => ({identifier: 0, target, clientX, clientY})
        fireEvent.touchStart(target, {touches: [touch(from)], changedTouches: [touch(from)]})
        fireEvent.touchEnd(target, {touches: [], changedTouches: [touch(to)]})
    }

    test('left is the next day and right the one before, up to the ends', () => {
        render(<PlanView content={plan(day('Day1'), day('Day2'))}/>)
        const shown = [[300, 100], [300, 100], [100, 300], [100, 300]].map(([from, to]) => {
            swipe([from, 300], [to, 310])
            return heading()
        })
        expect(shown).toEqual(['Day2', 'Day2', 'Day1', 'Day1'])
    })

    test('is the other way round in Persian, like the numbers', () => {
        render(<PlanView content={plan(day('روز اول'), day('روز دوم'))}/>)
        swipe([100, 300], [300, 300])
        expect(heading()).toBe('روز دوم')
    })

    test.each<[string, [number, number], [number, number]]>([
        ['scrolling', [300, 500], [220, 200]],
        ['a small movement', [300, 300], [260, 300]],
        ['the phone\'s own gesture from the side', [5, 300], [300, 300]],
    ])('%s changes nothing', (_, from, to) => {
        render(<PlanView content={plan(day('Day1'), day('Day2'), day('Day3'))}/>)
        fireEvent.click(screen.getByRole('button', {name: 'Day2'}))
        swipe(from, to)
        expect(heading()).toBe('Day2')
    })
})

describe('on wider screens', () => {
    const screenOf = (width: number) => vi.stubGlobal('matchMedia', (query: string) => ({
        matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? Infinity),
    }))
    const content = plan(day('Day1', [exercise({name: 'Warm-up'})], [exercise({id: 'e2', name: 'Fly', video: APARAT})]), day('Day2'))

    test('the first movement with a picture or video is open beside the list, until another is chosen', async () => {
        screenOf(1024)
        render(<PlanView content={content}/>)
        expect(within(screen.getByRole('region', {name: 'Fly'})).getByTitle('Fly video')).toBeTruthy()

        const pages = history.length
        await userEvent.click(screen.getByRole('button', {name: 'Warm-up'}))
        expect(screen.getByRole('region', {name: 'Warm-up'})).toBeTruthy()
        expect(screen.getByRole('button', {name: 'Warm-up'}).getAttribute('aria-current')).toBe('true')
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(history.length).toBe(pages)
    })

    test('one that was chosen there and fills a narrower screen is closed by Back', async () => {
        history.replaceState(null, '', '#/plan/a')
        let width = 1024
        const listeners = new Set<() => void>()
        vi.stubGlobal('matchMedia', (query: string) => ({
            get matches() { return width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? Infinity) },
            addEventListener: (_: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        }))
        const resize = (to: number) => act(() => {
            width = to
            listeners.forEach((listener) => listener())
        })
        render(<PlanView content={content}/>)
        await userEvent.click(screen.getByRole('button', {name: 'Warm-up'}))
        const pages = history.length
        for (const to of [375, 1024, 375]) resize(to)
        expect(screen.getByRole('dialog', {name: 'Warm-up'})).toBeTruthy()
        expect(history.length).toBeLessThanOrEqual(pages + 1)
        history.back()
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(location.hash).toBe('#/plan/a')
    })

    test('a sidebar names the days and takes the place of the footer', async () => {
        screenOf(1440)
        resetSession()
        setSession('signedIn', memoryStore([{...content, id: 'a', shareId: null}]))
        history.replaceState(null, '', '#/plan/a')
        render(<App/>)
        const sidebar = within(screen.getByRole('navigation'))
        await userEvent.click(await sidebar.findByRole('button', {name: 'Day2'}))
        expect(heading()).toBe('Day2')
        expect(screen.queryByRole('contentinfo')).toBeNull()
        for (const name of ['Home', 'My plans', 'Edit', 'Sign out']) expect(sidebar.getByRole('button', {name})).toBeTruthy()
    })

    test('another day starts at the top', async () => {
        render(<PlanView content={content}/>)
        document.documentElement.scrollTop = 500
        await userEvent.click(screen.getByRole('button', {name: 'Day2'}))
        expect(document.documentElement.scrollTop).toBe(0)
    })

    test('the page has the colour of the day', async () => {
        render(<PlanView content={content}/>)
        const color = () => document.documentElement.style.getPropertyValue('--page')
        expect(color()).toBe('var(--color-day-1)')
        await userEvent.click(screen.getByRole('button', {name: 'Day2'}))
        expect(color()).toBe('var(--color-day-2)')
    })
})

describe('the name of a saved plan', () => {
    beforeEach(() => {
        resetSession()
        localStorage.clear()
    })
    const open = (days: Day[], hash: string) => {
        setSession('signedIn', memoryStore([{...plan(...days), id: 'a', name: 'برنامه من', shareId: null}]))
        history.replaceState(null, '', hash)
        render(<App/>)
    }

    test.each(['#/plan/a', '#/'])('is above the day, which stays the heading, at %s', async (hash) => {
        localStorage.setItem('lastPlanId', 'a')
        open([day('Day1')], hash)
        const name = await screen.findByText('برنامه من')
        expect(name.getAttribute('dir')).toBe('auto')
        expect(name.compareDocumentPosition(screen.getByRole('heading', {level: 1})) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(heading()).toBe('Day1')
    })

    test('is there without days too', async () => {
        open([], '#/plan/a')
        expect(await screen.findByText('برنامه من')).toBeTruthy()
    })
})

describe('after a reload on a phone', () => {
    const days = ['Day1', 'Day2', 'Day3'].map((name) =>
        day(name, ...['Squat', 'Fly'].map((title, i) => [exercise({id: `e${i}`, name: `${title} ${name}`})])))
    const stored = (id: string, over: Day[] = days) => ({...plan(...over), id, name: `Plan ${id}`, shareId: null})
    let view: ReturnType<typeof render>
    let store: ReturnType<typeof memoryStore>

    beforeEach(() => {
        resetSession()
        localStorage.clear()
        store = memoryStore([stored('a'), stored('b')])
        setSession('signedIn', store)
        history.replaceState(null, '', '#/plan/a')
        view = render(<App/>)
    })
    afterEach(() => { vi.useRealTimers() })

    const click = async (name: string) => userEvent.click(await screen.findByRole('button', {name}))
    // as in a browser, the entry in the history keeps its state
    const reload = async () => {
        view.unmount()
        view = render(<App/>)
        await screen.findByRole('heading', {level: 1})
    }
    const visit = async (hash: string) => {
        view.unmount()
        history.pushState(null, '', hash)
        view = render(<App/>)
        await screen.findByRole('heading', {level: 1})
    }

    test('the same day is shown', async () => {
        await click('Day3')
        await reload()
        expect(heading()).toBe('Day3')
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    test('a swipe counts as choosing a day', async () => {
        const target = await screen.findByText('About Day1')
        const touch = (clientX: number) => [{identifier: 0, target, clientX, clientY: 300}]
        fireEvent.touchStart(target, {touches: touch(300)})
        fireEvent.touchEnd(target, {changedTouches: touch(100)})
        await reload()
        expect(heading()).toBe('Day2')
    })

    test('each plan has its own day, also at home', async () => {
        await click('Day3')
        await visit('#/plan/b')
        expect(heading()).toBe('Day1')
        await click('Day2')
        await visit('#/plan/a')
        expect(heading()).toBe('Day3')
        await visit('#/')
        await screen.findByText('Plan a')
        expect(heading()).toBe('Day3')
    })

    test('the starter has one too, at home and at its own address', async () => {
        localStorage.clear()
        await visit('#/')
        await click('Day 3')
        await reload()
        expect(heading()).toBe('Day 3')
        await visit('#/plan/starter')
        expect(heading()).toBe('Day 3')
    })

    test('a shared plan has one too, apart from the plan it is made from', async () => {
        const visitor = memoryStore()
        visitor.shares.set('a', plan(...days))
        setVisitorStore(visitor)
        await click('Day3')
        await visit('#/s/a')
        expect(screen.getByRole('heading', {name: 'Day1'})).toBeTruthy()
        await click('Day2')
        await reload()
        expect(screen.getByRole('heading', {name: 'Day2'})).toBeTruthy()
        await visit('#/plan/a')
        expect(heading()).toBe('Day3')
    })

    test('the first day is shown if the one from before was removed', async () => {
        await click('Day3')
        await click('Fly Day3')
        await store.save('a', stored('a', days.slice(0, 2)))
        view.unmount()
        setSession('signedOut') // drops what is kept on this device
        setSession('signedIn', store)
        await reload()
        expect(heading()).toBe('Day1')
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(history.state).toBeNull()
    })

    test('the open exercise is open again, and one Back closes it', async () => {
        await click('Day3')
        await click('Squat Day3')
        await click('Next')
        const pages = history.length
        await reload()
        expect(screen.getByRole('dialog', {name: 'Fly Day3'})).toBeTruthy()
        expect(history.length).toBe(pages)
        history.back()
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(location.hash).toBe('#/plan/a')
        expect(heading()).toBe('Day3')
        await reload()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    test('an exercise of the first day is open again without choosing a day', async () => {
        await click('Fly Day1')
        await reload()
        expect(screen.getByRole('dialog', {name: 'Fly Day1'})).toBeTruthy()
    })

    test('opening the plan another way shows the day, without the exercise', async () => {
        await click('Day3')
        await click('Fly Day3')
        await visit('#/plan/a')
        expect(heading()).toBe('Day3')
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    test('the next workout starts at the first day, with nothing open', async () => {
        await click('Day3')
        await click('Fly Day3')
        vi.useFakeTimers({now: Date.now() + REMEMBER_MS, toFake: ['Date']})
        await reload()
        expect(heading()).toBe('Day1')
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(history.state).toBeNull()
    })
})
