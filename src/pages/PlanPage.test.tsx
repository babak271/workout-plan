import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {memoryStore, resetSession, setSession} from '../test/session'
import type {Day, Exercise, PlanContent} from '../types/plan'
import {PlanView} from './PlanPage'

vi.mock('../firebase/session', () => import('../test/session'))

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
        expect(screen.getAllByText(/^Movement /).map((p) => p.textContent)).toEqual(['Movement 1'])
        expect(screen.queryByText('No exercises yet')).toBeNull()
    })

    test('treats a day of only empty movements as empty', () => {
        render(<PlanView content={plan(day('Day1', [], []))}/>)
        expect(screen.getByText('No exercises yet')).toBeTruthy()
        expect(screen.queryByText(/^Movement /)).toBeNull()
    })

    test('says "This plan has no days yet" for days: []', () => {
        render(<PlanView content={plan()}/>)
        expect(screen.getByText('This plan has no days yet')).toBeTruthy()
    })

    // jsdom does not compute dir="auto". A browser skips <bdi> and children with their own dir
    // when working it out, so the first name has to be the heading's own text.
    test('a combo takes its direction from the first name and isolates the others', () => {
        const names = ['اسکوات', 'Fly', 'پرس سینه']
        const combo = names.map((name, i) => exercise({id: `e${i}`, name}))
        render(<PlanView content={plan(day('Day1', combo))}/>)

        const title = screen.getByRole('heading', {level: 2})
        expect(title.getAttribute('dir')).toBe('auto')
        expect(title.firstChild?.nodeType).toBe(Node.TEXT_NODE)
        expect(title.firstChild?.textContent).toBe('اسکوات')
        expect([...title.children].map((c) => [c.tagName, c.textContent])).toEqual([['BDI', 'Fly'], ['BDI', 'پرس سینه']])
        expect(title.textContent).toBe('اسکوات & Fly & پرس سینه')
    })

    test('user text has dir="auto"', () => {
        const persian = exercise({name: 'پرس سینه', repeat: 'تا ناتوانی'})
        render(<PlanView content={plan(day('روز اول', [persian]))}/>)

        for (const text of ['پرس سینه', 'تا ناتوانی', 'About روز اول']) {
            expect(screen.getByText(text).getAttribute('dir'), text).toBe('auto')
        }
        expect(screen.getByRole('heading', {level: 1}).getAttribute('dir')).toBe('auto')
        expect(screen.getByRole('button', {name: 'روز اول'}).getAttribute('dir')).toBe('auto')
    })

    test('embeds an allowed video, titled with the exercise and loaded lazily', () => {
        const video = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
        render(<PlanView content={plan(day('Day1', [exercise({video})]))}/>)

        const frame = screen.getByTitle('Squat video')
        expect(frame.getAttribute('src')).toBe(video)
        expect(frame.getAttribute('loading')).toBe('lazy')
    })

    test('renders no iframe for a disallowed video', () => {
        const video = 'https://example.com/embed/AQjvdYAM7Q8'
        const {container} = render(<PlanView content={plan(day('Day1', [exercise({video})]))}/>)
        expect(container.querySelector('iframe')).toBeNull()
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
        expect(name.nextElementSibling).toBe(screen.getByRole('heading', {level: 1}))
        expect(heading()).toBe('Day1')
    })

    test('is there without days too', async () => {
        open([], '#/plan/a')
        expect(await screen.findByText('برنامه من')).toBeTruthy()
    })
})
