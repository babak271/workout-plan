import {act, cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {ServiceError} from '../firebase/errors'
import {type LibraryExercise, loadLibrary, loadSteps} from '../lib/library'
import {starter} from '../starter'
import {field, planName} from '../test/editor'
import {memoryStore, resetSession, setSession, signIn, signInGives, signOut} from '../test/session'
import type {Exercise, Plan} from '../types/plan'

vi.mock('../firebase/session', () => import('../test/session'))
vi.mock('../lib/library', async (importOriginal) => ({
    ...await importOriginal<typeof import('../lib/library')>(),
    loadLibrary: vi.fn(),
    loadSteps: vi.fn(),
}))

const entry = (id: string, title: string, primary: string[]): LibraryExercise =>
    ({id, title, primary, secondary: [], equipment: [], svg: [`svg/${id}.svg`]})
const library = [
    entry('0121', 'Front Squat', ['quadriceps']),
    entry('0122', 'Barbell Squat', ['quadriceps']),
    entry('0200', 'Calf Raise', ['soleus']),
    entry('0201', 'Jump', ['gastrocnemius']),
]

const exercise = (id: string, name: string, over: Partial<Exercise> = {}): Exercise =>
    ({id, name, repeat: '', libraryId: null, video: null, ...over})

/** Day 1: Squat, then Fly & Dip. Day 2: Run. */
const mine = (): Plan => ({
    id: 'a', name: 'Mine', description: '', shareId: null,
    days: [
        {
            id: 'd1', name: 'Day 1', info: '', movements: [
                {id: 'm1', exercises: [exercise('e1', 'Squat')]},
                {id: 'm2', exercises: [exercise('e2', 'Fly'), exercise('e3', 'Dip')]},
            ],
        },
        {id: 'd2', name: 'Day 2', info: '', movements: [{id: 'm3', exercises: [exercise('e4', 'Run')]}]},
    ],
})

const confirm = vi.fn<(message?: string) => boolean>()
const user = userEvent.setup()

const open = (hash: string) => {
    history.replaceState(null, '', hash)
    render(<App/>)
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', {name})
const click = (name: string | RegExp) => user.click(button(name))
const fill = async (input: HTMLElement, text: string) => {
    await user.clear(input)
    await user.type(input, text)
}
const focused = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent

/** whether the browser would ask before closing the page */
const closingAsks = () => !window.dispatchEvent(new Event('beforeunload', {cancelable: true}))

/** The editor on the plan above, with the store it saves to */
async function edit(plan = mine()) {
    const store = memoryStore([plan])
    setSession('signedIn', store)
    open('#/edit/a')
    await planName()
    return store
}

async function save(store: ReturnType<typeof memoryStore>) {
    await click('Save')
    await waitFor(() => expect(location.hash).toBe('#/plan/a'))
    return store.saved.get('a')!
}
const names = (plan: Plan) => plan.days.map((d) => d.movements.map((m) => m.exercises.map((e) => e.name)))

beforeEach(() => {
    resetSession()
    localStorage.clear()
    sessionStorage.clear()
    vi.mocked(loadLibrary).mockReset().mockResolvedValue(library)
    vi.mocked(loadSteps).mockReset().mockResolvedValue(['Stand up.', 'Sit down.'])
    confirm.mockReset().mockReturnValue(true)
    vi.stubGlobal('confirm', confirm)
})

afterEach(() => { vi.unstubAllGlobals() })

describe('the starter plan', () => {
    test('is copied first, and the copy opens', async () => {
        const store = memoryStore()
        setSession('signedIn', store)
        open('#/edit/starter')
        const pages = history.length
        await click('Make a copy to edit')
        expect((await planName()).value).toBe(starter.name)
        const [id] = store.saved.keys()
        expect(location.hash).toBe(`#/edit/${id}`)
        expect(history.length).toBe(pages) // Back does not offer to make another copy
        expect(signIn).not.toHaveBeenCalled()
    })

    test('signed out, signing in comes first and the copy then follows by itself', async () => {
        setSession('signedOut')
        open('#/edit/starter')
        const store = memoryStore()
        signInGives(store)
        await click('Make a copy to edit')
        expect(await planName()).toBeTruthy()
        expect(store.save).toHaveBeenCalledTimes(1)
    })

    test('cancelling sign-in copies nothing, not even after signing in elsewhere', async () => {
        setSession('signedOut')
        open('#/edit/starter')
        await click('Make a copy to edit')
        const store = memoryStore()
        setSession('signedIn', store)
        await act(async () => {})
        expect(store.save).not.toHaveBeenCalled()
        expect(button('Make a copy to edit').disabled).toBe(false)
    })
})

describe('editing', () => {
    test('renames the plan and a day', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'برنامه من')
        await fill(field('Day name'), 'Legs')
        const saved = await save(store)
        expect(saved.name).toBe('برنامه من')
        expect(saved.days.map((d) => d.name)).toEqual(['Legs', 'Day 2'])
        expect(await screen.findByRole('heading', {name: 'Legs'})).toBeTruthy()
        expect(localStorage.getItem('lastPlanId')).toBe('a')
    })

    test('user-entered fields take their direction from the text and enforce the limits', async () => {
        await edit()
        for (const input of screen.getAllByRole<HTMLInputElement>('textbox')) {
            expect(input.dir).toBe('auto')
        }
        expect(field('Plan name').maxLength).toBe(100)
        expect(field('Plan description (optional)').maxLength).toBe(500)
    })

    test('adds, moves and removes a day', async () => {
        const store = await edit()
        expect(button('Move Day 1 up').disabled).toBe(true)
        await click('Day 2')
        expect(button('Move Day 2 down').disabled).toBe(true)

        await click('Add day')
        expect(document.activeElement).toBe(field('Day name'))
        expect(field('Day name').value).toBe('Day 3')
        await click('Move Day 3 up')
        expect(focused()).toBe('Move Day 3 up')
        await click('Move Day 3 up')
        expect(focused()).toBe('Move Day 3 down') // up is disabled at the top

        await click('Day 2')
        await click('Remove Day 2') // it has an exercise
        const dialog = screen.getByRole('dialog', {name: 'Remove Day 2?'})
        await user.click(within(dialog).getByRole('button', {name: 'Cancel'}))
        expect(button('Remove Day 2')).toBeTruthy()
        await click('Remove Day 2')
        await click('Remove')
        expect(focused()).toBe('Day 1') // the day that is left in its place
        expect(field('Day name').value).toBe('Day 1')

        expect((await save(store)).days.map((d) => d.name)).toEqual(['Day 3', 'Day 1'])
    })

    test('removing the last day leaves a message and a working "Add day"', async () => {
        const plan = mine()
        plan.days = [{...plan.days[0], movements: []}]
        const store = await edit(plan)
        await click('Remove Day 1') // nothing in it, so no question
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(screen.getByText('This plan has no days yet')).toBeTruthy()
        expect(document.activeElement).toBe(button('Add day'))

        await click('Add day')
        expect(screen.queryByText('This plan has no days yet')).toBeNull()
        expect((await save(store)).days.map((d) => d.name)).toEqual(['Day 1'])
    })

    test('moves and removes movements, and drops empty ones on Save', async () => {
        const store = await edit()
        await click('Move movement 1 down')
        expect(focused()).toBe('Move movement 2 up')
        await click('Add movement')
        expect(document.activeElement).toBe(button('Add exercise to movement 3'))

        await click('Fly & Dip')
        await click('Remove movement 1')
        await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Remove'}))
        expect(focused()).toBe('Movement 1')

        expect(names(await save(store))).toEqual([[['Squat']], [['Run']]])
    })

    test('moves and removes exercises inside a movement, without a question', async () => {
        const store = await edit()
        await click('Fly & Dip')
        await click('Move Dip up')
        await click('Remove Fly')
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(names(await save(store))[0]).toEqual([['Squat'], ['Dip']])
    })

    test('an empty day name falls back to its number', async () => {
        const store = await edit()
        await user.clear(field('Day name'))
        expect((await save(store)).days[0].name).toBe('Day 1')
    })

    test('stops adding at the limits', async () => {
        const plan = mine()
        plan.days = Array.from({length: 14}, (_, i) => ({...plan.days[1], id: `d${i}`, movements: []}))
        plan.days[0].movements = [
            {id: 'm', exercises: Array.from({length: 6}, (_, i) => exercise(`e${i}`, `E${i}`))},
        ]
        await edit(plan)
        expect(button('Add day').disabled).toBe(true)
        expect(button('Add exercise to movement 1').disabled).toBe(true)
        expect(button('Add movement').disabled).toBe(false)
    })
})

describe('the fields of the plan and the day on a phone', () => {
    const line = (name: RegExp) => screen.getByRole('button', {name})
    const shown = (name: string) => screen.queryByRole('textbox', {name}) !== null

    test('are folded into lines, which say the name and open on a tap', async () => {
        setSession('signedIn', memoryStore([mine()]))
        open('#/edit/a')
        expect((await screen.findByRole('button', {name: /^Plan name and description/})).textContent).toContain('Mine')
        expect([shown('Plan name'), shown('Day name'), shown('Exercise name')]).toEqual([false, false, true])
        await user.click(line(/^Plan name/))
        await user.click(line(/^Day name/))
        expect([shown('Plan name'), shown('Day name')]).toEqual([true, true])
        await user.click(line(/^Plan name/))
        expect(shown('Plan name')).toBe(false)
    })

    test('of a new plan are open', async () => {
        setSession('signedIn', memoryStore())
        open('#/edit/new')
        expect(await screen.findByRole('textbox', {name: 'Plan name'})).toBeTruthy()
    })

    test('are opened by Save if the name is missing', async () => {
        await edit()
        await user.clear(field('Plan name'))
        await user.click(line(/^Plan name/))
        await click('Save')
        expect(document.activeElement).toBe(screen.getByRole('textbox', {name: 'Plan name'}))
    })
})

describe('instructions', () => {
    const LABEL = 'Instructions (optional)'
    const steps = 'Stand up.\nSit down.'
    const drawn = (over: Partial<Exercise> = {}) => {
        const plan = mine()
        plan.days[0].movements[0].exercises = [exercise('e1', 'Squat', {libraryId: '0122', ...over})]
        return plan
    }
    const saved = async (store: ReturnType<typeof memoryStore>) => (await save(store)).days[0].movements[0].exercises[0]

    test('start with the library\'s steps, which are not stored unless they are changed', async () => {
        const store = await edit(drawn())
        await waitFor(() => expect(field(LABEL).value).toBe(steps))
        expect(field(LABEL).maxLength).toBe(1000)
        await user.type(field(LABEL), '!')
        await user.type(field(LABEL), '{Backspace}')
        expect('instructions' in await saved(store)).toBe(false)
    })

    test('are stored once they are changed', async () => {
        const store = await edit(drawn())
        await waitFor(() => expect(field(LABEL).value).toBe(steps))
        await user.type(field(LABEL), ' Slowly.')
        expect((await saved(store)).instructions).toBe(`${steps} Slowly.`)
    })

    test('that are cleared give way to the library\'s on leaving the field', async () => {
        const store = await edit(drawn({instructions: 'Mine'}))
        await user.clear(field(LABEL))
        expect(field(LABEL).value).toBe('')
        await user.tab()
        await waitFor(() => expect(field(LABEL).value).toBe(steps))
        expect('instructions' in await saved(store)).toBe(false)
    })

    test('can be written without a picture, and stay when one is chosen', async () => {
        const store = await edit()
        expect(field(LABEL).value).toBe('')
        await user.type(field(LABEL), 'Mine')
        await click('Add picture to Squat')
        await user.click(await screen.findByRole('button', {name: /Barbell Squat/}))
        expect(await saved(store)).toMatchObject({libraryId: '0122', instructions: 'Mine'})
    })
})

describe('one thing at a time', () => {
    test('choosing a day shows its fields in place of the other day\'s', async () => {
        await edit()
        expect(field('Exercise name').value).toBe('Squat')
        await click('Day 2')
        expect(button('Day 2').getAttribute('aria-pressed')).toBe('true')
        expect(field('Day name').value).toBe('Day 2')
        expect(field('Exercise name').value).toBe('Run')
    })

    test('opening a movement closes the other one, and a second tap closes it too', async () => {
        await edit()
        await click('Fly & Dip')
        expect(button('Squat').getAttribute('aria-expanded')).toBe('false')
        expect(screen.getAllByRole<HTMLInputElement>('textbox', {name: 'Exercise name'}).map((i) => i.value)).toEqual(['Fly', 'Dip'])
        await click('Fly & Dip')
        expect(screen.queryByRole('textbox', {name: 'Exercise name'})).toBeNull()
    })

    test('a mistake in a closed movement is marked, and Save opens it', async () => {
        await edit()
        await user.clear(field('Exercise name'))
        await click('Fly & Dip')
        await click('Save')
        expect(document.activeElement).toBe(field('Exercise name'))
        await click('Fly & Dip')
        expect(button(/Movement 1.*To repair/)).toBeTruthy()
    })
})

describe('on wider screens', () => {
    let width = 1024
    const listeners = new Set<() => void>()
    const resize = (to: number) => act(() => {
        width = to
        listeners.forEach((listener) => listener())
    })
    beforeEach(() => {
        width = 1024
        vi.stubGlobal('matchMedia', (query: string) => ({
            get matches() { return width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? Infinity) },
            addEventListener: (_: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        }))
    })

    test('the fields of the plan and the day are not folded', async () => {
        setSession('signedIn', memoryStore([mine()]))
        open('#/edit/a')
        expect(await screen.findByRole('textbox', {name: 'Plan name'})).toBeTruthy()
        expect(screen.getByRole('textbox', {name: 'Day name'})).toBeTruthy()
        expect(screen.queryByRole('button', {name: /name and/})).toBeNull()
    })

    test('what was typed and what is open stay when the layout changes', async () => {
        const store = await edit()
        await click('Fly & Dip')
        await fill(screen.getAllByRole('textbox', {name: 'Sets and reps'})[0], '5×5')
        for (const to of [375, 1440, 1024]) {
            resize(to)
            expect(screen.getAllByRole<HTMLInputElement>('textbox', {name: 'Sets and reps'})[0].value).toBe('5×5')
        }
        expect((await save(store)).days[0].movements[1].exercises[0].repeat).toBe('5×5')
    })

    test('the library opens in place of the fields, and Escape or a choice brings them back', async () => {
        const store = await edit()
        await click('Add exercise to movement 1')
        expect(screen.queryByRole('dialog')).toBeNull()
        const picker = within(screen.getByRole('region', {name: 'Add exercise'}))
        expect(document.activeElement).toBe(picker.getByRole('textbox'))
        await user.keyboard('{Escape}')
        expect(document.activeElement).toBe(button('Add exercise to movement 1'))

        await click('Add picture to Squat')
        await user.click(await screen.findByRole('button', {name: /Barbell Squat/}))
        expect(document.activeElement).toBe(button('Change picture of Squat'))
        expect((await save(store)).days[0].movements[0].exercises).toEqual([exercise('e1', 'Squat', {libraryId: '0122'})])
    })

    test('the library stays open with its search when the layout changes', async () => {
        const store = await edit()
        await click('Fly & Dip')
        await click('Add exercise to movement 2')
        const search = () => field('Search or type a name')
        await user.type(search(), 'squat')
        await user.selectOptions(await screen.findByRole('combobox', {name: 'Muscle'}), 'Quads')
        for (const to of [375, 1440, 375]) {
            resize(to)
            expect(search().value).toBe('squat')
            expect((await screen.findByRole<HTMLSelectElement>('combobox', {name: 'Muscle'})).value).toBe('Quads')
            expect(document.activeElement).toBe(search())
        }
        await user.click(screen.getByRole('button', {name: /Front Squat/}))
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(names(await save(store))[0]).toEqual([['Squat'], ['Fly', 'Dip', 'Front Squat']])
    })

    test('the library of a movement that was closed on a phone stays open too', async () => {
        await edit()
        resize(375)
        await click('Squat') // closes it
        resize(1024)
        await click('Add exercise to movement 1')
        resize(375)
        expect(screen.getByRole('dialog', {name: 'Add exercise'})).toBeTruthy()
    })

    test('choosing another movement or day closes the library for good', async () => {
        await edit()
        for (const away of ['Fly & Dip', 'Day 2']) {
            await click('Add exercise to movement 1')
            await click(away)
            expect(screen.queryByRole('region', {name: 'Add exercise'})).toBeNull()
            await click(away === 'Day 2' ? 'Day 1' : 'Squat')
            expect(screen.queryByRole('region', {name: 'Add exercise'})).toBeNull()
        }
    })

    test('Save shows a mistake that the open library hides', async () => {
        await edit()
        await user.clear(field('Exercise name'))
        await click('Add exercise to movement 1')
        await click('Save')
        expect(document.activeElement).toBe(field('Exercise name'))
    })
})

describe('the exercise picker', () => {
    const openPicker = async () => {
        await click('Add exercise to movement 1')
        return within(await screen.findByRole('dialog', {name: 'Add exercise'}))
    }

    test('adds a library exercise to the same movement', async () => {
        const store = await edit()
        const picker = await openPicker()
        await user.type(picker.getByRole('textbox', {name: 'Search or type a name'}), 'barbell')
        await user.click(await picker.findByRole('button', {name: /Barbell Squat/}))

        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(screen.getAllByRole('textbox', {name: 'Sets and reps'})[1])
        expect((await save(store)).days[0].movements[0].exercises).toEqual([
            exercise('e1', 'Squat'),
            {id: expect.any(String), name: 'Barbell Squat', repeat: '', libraryId: '0122', video: null},
        ])
    })

    test('"Use this name" adds a custom exercise', async () => {
        const store = await edit()
        const picker = await openPicker()
        const use = picker.getByRole<HTMLButtonElement>('button', {name: 'Use this name'})
        expect(use.disabled).toBe(true)
        await user.type(picker.getByRole('textbox'), 'My move')
        await user.click(use)
        expect((await save(store)).days[0].movements[0].exercises[1]).toMatchObject({name: 'My move', libraryId: null})
    })

    test('filters by the labels of primary muscles', async () => {
        await edit()
        const picker = await openPicker()
        await picker.findByRole('button', {name: /Front Squat/})
        const muscle = picker.getByRole('combobox', {name: 'Muscle'})
        expect(within(muscle).getAllByRole('option').map((o) => o.textContent)).toEqual(['All muscles', 'Calves', 'Quads'])

        await user.selectOptions(muscle, 'Calves')
        expect(picker.queryByRole('button', {name: /Front Squat/})).toBeNull()
        expect(picker.getByRole('button', {name: /Calf Raise/}).querySelector('img')?.getAttribute('loading')).toBe('lazy')
        expect(picker.getByRole('button', {name: /Jump/})).toBeTruthy()
        expect(picker.getByRole('status').textContent).toBe('2 exercises')
    })

    test('without the library a custom name still works, and there is a retry', async () => {
        vi.mocked(loadLibrary).mockRejectedValueOnce(new Error('offline'))
        await edit()
        const picker = await openPicker()
        expect((await picker.findByRole('alert')).textContent).toBe('The exercise library didn\'t load.')
        await user.type(picker.getByRole('textbox'), 'My move')
        expect(picker.getByRole<HTMLButtonElement>('button', {name: 'Use this name'}).disabled).toBe(false)

        await user.clear(picker.getByRole('textbox'))
        await user.click(picker.getByRole('button', {name: 'Try again'}))
        expect(await picker.findByRole('button', {name: /Barbell Squat/})).toBeTruthy()
    })

    test('keeps focus inside, and gives it back on Escape', async () => {
        await edit()
        const picker = await openPicker()
        await picker.findByRole('button', {name: /Jump/})
        expect(document.activeElement).toBe(picker.getByRole('textbox'))
        const close = picker.getByRole('button', {name: 'Close'})
        close.focus()
        await user.tab({shift: true})
        expect(document.activeElement).toBe(picker.getByRole('button', {name: /Jump/}))
        await user.tab()
        expect(document.activeElement).toBe(close)

        await user.keyboard('{Escape}')
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(button('Add exercise to movement 1'))
    })

    test('changes the picture of an exercise and keeps the name they gave it', async () => {
        const store = await edit()
        await click('Add picture to Squat')
        await user.click(await screen.findByRole('button', {name: /Barbell Squat/}))
        expect(document.activeElement).toBe(button('Change picture of Squat'))
        expect((await save(store)).days[0].movements[0].exercises).toEqual([exercise('e1', 'Squat', {libraryId: '0122'})])
    })

    test('"No picture" removes only the picture', async () => {
        const video = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
        const plan = mine()
        plan.days[0].movements[0].exercises = [exercise('e1', 'Barbell Squat', {repeat: '3×10', libraryId: '0122', video})]
        const store = await edit(plan)
        await click('Change picture of Barbell Squat')
        const picker = within(screen.getByRole('dialog', {name: 'Choose a picture'}))
        expect(picker.queryByRole('button', {name: 'Use this name'})).toBeNull()
        await user.type(picker.getByRole('textbox', {name: 'Search'}), 'zzz')
        expect(await picker.findByText('Nothing found.')).toBeTruthy()

        await user.click(picker.getByRole('button', {name: 'No picture'}))
        expect(document.activeElement).toBe(button('Add picture to Barbell Squat'))
        expect((await save(store)).days[0].movements[0].exercises)
            .toEqual([exercise('e1', 'Barbell Squat', {repeat: '3×10', video})])
    })
})

describe('checks before saving', () => {
    const VIMEO = 'Use a YouTube or Aparat link.'
    const video = () => screen.getAllByRole<HTMLInputElement>('textbox', {name: 'Video link (optional)'})[0]

    test('a Vimeo link is refused when the field is left and on Save', async () => {
        const store = await edit()
        await user.type(video(), 'https://vimeo.com/1')
        expect(screen.queryByText(VIMEO)).toBeNull()
        await user.tab()
        expect(screen.getByRole('alert').textContent).toBe(VIMEO)
        expect(video().getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)

        await click('Save')
        expect(store.save).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(video())
        expect(video().value).toBe('https://vimeo.com/1')
    })

    test('a good link is shown and saved as its embed URL; emptying the field removes it', async () => {
        const embed = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
        const store = await edit()
        await user.type(video(), 'youtu.be/AQjvdYAM7Q8')
        await user.tab()
        expect(video().value).toBe(embed)
        expect((await save(store)).days[0].movements[0].exercises[0].video).toBe(embed)

        await click('Edit')
        await planName()
        expect(video().value).toBe(embed)
        await user.clear(video())
        expect((await save(store)).days[0].movements[0].exercises[0].video).toBeNull()
    })

    test('an empty plan name blocks Save, is explained and gets focus', async () => {
        const store = await edit()
        await user.clear(field('Plan name'))
        await click('Save')
        expect(screen.getByRole('alert').textContent).toBe('Give your plan a name.')
        expect(field('Plan name').getAttribute('aria-invalid')).toBe('true')
        expect(document.activeElement).toBe(field('Plan name'))
        expect(store.save).not.toHaveBeenCalled()

        await user.type(field('Plan name'), 'x')
        expect(screen.queryByRole('alert')).toBeNull()
    })

    test('an unnamed exercise blocks Save, and its closed day opens', async () => {
        const store = await edit()
        await click('Day 2')
        await user.clear(field('Exercise name'))
        await click('Day 1')
        expect(field('Exercise name').value).toBe('Squat')

        await click('Save')
        expect(screen.getByRole('alert').textContent).toBe('Give every exercise a name.')
        expect(document.activeElement).toBe(field('Exercise name'))
        expect(field('Day name').value).toBe('Day 2')
        expect(store.save).not.toHaveBeenCalled()
    })
})

describe('saving', () => {
    test('is disabled while saving, so two quick clicks save once', async () => {
        const store = await edit()
        let finish = () => {}
        store.save.mockImplementation(() => new Promise((resolve) => { finish = () => resolve(null) }))
        await user.dblClick(button('Save'))
        expect(button('Saving…').disabled).toBe(true)
        expect(store.save).toHaveBeenCalledTimes(1)
        await act(async () => finish())
        expect(location.hash).toBe('#/plan/a')
    })

    test('a new plan gets its ID when it opens: a failed save keeps the edits and a retry reuses it', async () => {
        const store = memoryStore()
        store.save.mockRejectedValueOnce(new ServiceError('unreachable'))
        setSession('signedIn', store)
        open('#/edit/new')
        await fill(field('Plan name'), 'Fresh')
        await click('Save')
        expect((await screen.findByRole('alert')).textContent).toMatch(/^Can't reach the service/)
        expect(field('Plan name').value).toBe('Fresh')
        expect(document.activeElement).toBe(button('Save'))

        await click('Save')
        await waitFor(() => expect(location.hash).toMatch(/^#\/plan\//))
        const ids = store.save.mock.calls.map((call) => call[0])
        expect(ids).toHaveLength(2)
        expect(ids[0]).toBe(ids[1])
        expect(location.hash).toBe(`#/plan/${ids[0]}`)
        expect(confirm).not.toHaveBeenCalled()
    })

    test('someone who left while it was saving is not pulled back, but home will show the plan', async () => {
        const store = memoryStore()
        setSession('signedIn', store)
        open('#/edit/new')
        let finish = () => {}
        store.save.mockImplementation(() => new Promise((resolve) => { finish = () => resolve(null) }))
        await click('Save')
        await click('My plans')
        await screen.findByRole('heading', {name: 'My plans'})
        await act(async () => finish())
        expect(location.hash).toBe('#/plans')
        expect(localStorage.getItem('lastPlanId')).toBe(store.save.mock.calls[0][0])
    })
})

describe('unsaved changes', () => {
    test('leaving asks first', async () => {
        await edit()
        await user.type(field('Plan name'), '!')
        confirm.mockReturnValue(false)
        await click('My plans')
        expect(confirm).toHaveBeenCalledExactlyOnceWith('Leave without saving?')
        expect(field('Plan name').value).toBe('Mine!')

        confirm.mockReturnValue(true)
        await click('My plans')
        expect(await screen.findByRole('heading', {name: 'My plans'})).toBeTruthy()
    })

    test('without changes nothing asks', async () => {
        await edit()
        expect(closingAsks()).toBe(false)
        await click('My plans')
        expect(confirm).not.toHaveBeenCalled()
    })

    test('closing the page asks only while there are changes', async () => {
        const store = await edit()
        await user.type(field('Plan name'), '!')
        expect(closingAsks()).toBe(true)
        await save(store)
        await screen.findByRole('heading', {name: 'Day 1'})
        expect(closingAsks()).toBe(false)
    })

    test('survive being signed out, and can be saved after signing in again', async () => {
        const store = await edit()
        await user.type(field('Plan name'), '!')
        setSession('signedOut')
        expect(field('Plan name').value).toBe('Mine!')
        expect(screen.queryByRole('button', {name: 'Save'})).toBeNull()

        signInGives(store)
        await click('Sign in to save')
        expect((await save(store)).name).toBe('Mine!')
    })

    test('signing out without changes closes the plan', async () => {
        await edit()
        setSession('signedOut')
        expect(screen.queryByRole('textbox')).toBeNull()
    })
})

describe('when someone else signs in', () => {
    const OTHERS = 'These changes belong to another account. Sign in with that account to save them.'
    const openAs = async (hash: string) => {
        const store = memoryStore([mine()])
        setSession('signedIn', store, 'alice')
        open(hash)
        await planName()
        return store
    }

    test.each([
        ['a new draft', '#/edit/new', 'after a sign-out', true],
        ['a new draft', '#/edit/new', 'directly', false],
        ['a stored plan', '#/edit/a', 'after a sign-out', true],
        ['a stored plan', '#/edit/a', 'directly', false],
    ])('the edits of %s at %s stay and are not saved, %s', async (_, hash, __, signedOutFirst) => {
        const alices = await openAs(hash)
        await fill(field('Plan name'), 'Edited')
        if (signedOutFirst) setSession('signedOut')
        const bobs = memoryStore()
        setSession('signedIn', bobs, 'bob')

        expect(screen.getByRole('alert').textContent).toBe(OTHERS)
        expect(field('Plan name').value).toBe('Edited')
        expect(screen.queryByRole('button', {name: 'Save'})).toBeNull()
        expect(document.body.textContent).not.toMatch(/alice|bob/)

        // switching back
        signOut.mockImplementation(async () => setSession('signedOut'))
        await click('Sign out to switch')
        expect(screen.queryByText(OTHERS)).toBeNull()
        signInGives(alices, 'alice')
        await click('Sign in to save')
        await click('Save')
        await waitFor(() => expect(location.hash).toMatch(/^#\/plan\//))
        expect(bobs.save).not.toHaveBeenCalled()
        expect(alices.save).toHaveBeenCalledExactlyOnceWith(location.hash.slice('#/plan/'.length), expect.objectContaining({name: 'Edited'}), expect.anything())
        if (hash === '#/edit/a') expect(location.hash).toBe('#/plan/a')
    })

    test('a new draft whose save failed keeps its ID for its owner', async () => {
        const alices = await openAs('#/edit/new')
        alices.save.mockRejectedValueOnce(new ServiceError('unreachable'))
        await fill(field('Plan name'), 'Edited')
        await click('Save')
        await screen.findByRole('alert')
        setSession('signedIn', memoryStore(), 'bob')
        setSession('signedIn', alices, 'alice')
        await click('Save')
        await waitFor(() => expect(location.hash).toMatch(/^#\/plan\//))
        const [first, second] = alices.save.mock.calls.map((call) => call[0])
        expect(second).toBe(first)
    })

    test('an unchanged stored plan closes', async () => {
        await openAs('#/edit/a')
        setSession('signedIn', memoryStore([], ['a']), 'bob')
        expect(await screen.findByText(/^We can't find this plan/)).toBeTruthy()
        expect(screen.queryByRole('textbox')).toBeNull()
    })

    test('an unchanged new draft makes way for one of their own, with another ID', async () => {
        const alices = await openAs('#/edit/new')
        alices.save.mockRejectedValueOnce(new ServiceError('unreachable'))
        await click('Save')
        await screen.findByRole('alert')

        const bobs = memoryStore()
        setSession('signedIn', bobs, 'bob')
        expect(screen.queryByRole('alert')).toBeNull()
        expect(closingAsks()).toBe(false) // it starts without changes
        await click('Save')
        await waitFor(() => expect(location.hash).toMatch(/^#\/plan\//))
        expect(bobs.save).toHaveBeenCalledTimes(1)
        expect(bobs.save.mock.calls[0][0]).not.toBe(alices.save.mock.calls[0][0])
    })
})

const RESTORED = 'Your unsaved changes were restored.'
const CHANGED = 'This plan was changed on another device.'
const elsewhere = (name = 'Changed elsewhere'): Plan => ({...mine(), name})

/** The page is discarded and comes back, with the same people and plans */
const reload = async () => {
    cleanup()
    render(<App/>)
    await act(async () => {})
}

/** The next save goes through, but the answer does not arrive in time. */
const landButTimeOut = (store: ReturnType<typeof memoryStore>) => {
    const reallySave = store.save.getMockImplementation()!
    store.save.mockImplementationOnce(async (...args) => {
        await reallySave(...args)
        throw new ServiceError('unreachable')
    })
}
const timedOut = async () => expect((await screen.findByRole('alert')).textContent).toMatch(/^Can't reach the service/)
const conflict = async () => expect((await screen.findByRole('alert')).textContent).toBe(CHANGED)
const opened = async (id: string) => {
    await waitFor(() => expect(location.hash).toBe(`#/plan/${id}`))
    expect(confirm).not.toHaveBeenCalled()
}

describe('a plan that was changed elsewhere', () => {
    /** The editor after a Save that found the change */
    async function conflicting() {
        const store = await edit()
        await fill(field('Plan name'), 'My version')
        store.saved.set('a', elsewhere())
        await click('Save')
        await conflict()
        return store
    }

    test('is not overwritten, and the edits stay', async () => {
        const store = await conflicting()
        expect(store.saved.get('a')).toEqual(elsewhere())
        expect(field('Plan name').value).toBe('My version')
        expect(document.activeElement).toBe(button('Save'))
        expect(closingAsks()).toBe(true)

        await click('Save') // it does not mean "replace"
        await conflict()
        expect(store.saved.get('a')).toEqual(elsewhere())
    })

    test('can be replaced', async () => {
        const store = await conflicting()
        await click('Replace it with mine')
        await opened('a')
        expect(store.saved.get('a')!.name).toBe('My version')
        expect(store.saved.size).toBe(1)
    })

    test.each([
        ['to something else', elsewhere('Changed again')],
        ['back to what it was', mine()],
    ])('is not replaced if it has changed once more, %s', async (_, latest) => {
        const store = await conflicting()
        store.saved.set('a', latest)
        await click('Replace it with mine')
        await conflict()
        expect(store.saved.get('a')).toEqual(latest)

        await click('Replace it with mine')
        await opened('a')
        expect(store.saved.get('a')!.name).toBe('My version')
    })

    test('stays, when the edits are saved as a new plan, which opens', async () => {
        const store = await conflicting()
        landButTimeOut(store)
        await click('Save mine as a new plan')
        await timedOut()
        expect(screen.queryByRole('button', {name: 'Replace it with mine'})).toBeNull()
        expect(screen.getByRole('heading', {level: 1}).textContent).toBe('New plan')

        await fill(field('Plan name'), 'Edited since')
        await click('Save') // saves the same new plan
        const [, newPlan] = [...store.saved.values()]
        await opened(newPlan.id)
        expect([...store.saved.values()].map(({id, name}) => [id, name]))
            .toEqual([['a', 'Changed elsewhere'], [newPlan.id, 'Edited since']])
        expect(localStorage.getItem('lastPlanId')).toBe(newPlan.id)
    })

    test('with a problem in the edits, asks to repair that first', async () => {
        const store = await conflicting()
        const saves = store.save.mock.calls.length
        await user.clear(field('Plan name'))
        await click('Save mine as a new plan')
        expect(document.activeElement).toBe(field('Plan name'))
        expect(store.save).toHaveBeenCalledTimes(saves)

        await user.type(field('Plan name'), 'Repaired')
        await click('Replace it with mine')
        await opened('a')
        expect(store.saved.get('a')!.name).toBe('Repaired')
    })

    test('offers nothing to someone else', async () => {
        const store = await conflicting()
        const bobs = memoryStore()
        setSession('signedIn', bobs, 'bob')
        expect(screen.queryByText(CHANGED)).toBeNull()
        expect(screen.queryByRole('button', {name: 'Replace it with mine'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'Save mine as a new plan'})).toBeNull()

        setSession('signedIn', store, 'alice')
        await click('Save mine as a new plan')
        await waitFor(() => expect(store.saved.size).toBe(2))
        expect(bobs.save).not.toHaveBeenCalled()
    })

    test('does not include sharing, or stopping to share', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'My version')
        store.saved.set('a', {...mine(), shareId: 'link'})
        expect((await save(store))).toMatchObject({name: 'My version', shareId: 'link'})
    })

    test('does not include an own save that timed out but went through, also after more edits', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'First')
        landButTimeOut(store)
        await click('Save')
        await timedOut()
        expect(store.saved.get('a')!.name).toBe('First')

        await fill(field('Plan name'), 'Second')
        expect((await save(store)).name).toBe('Second')
    })

    test('a plan deleted elsewhere is created again', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'My version')
        store.saved.clear()
        expect((await save(store)).name).toBe('My version')
    })
})

describe('after the browser has discarded the page', () => {
    const video = () => screen.getAllByRole<HTMLInputElement>('textbox', {name: 'Video link (optional)'})[0]

    test('unfinished changes are back as they were, without waiting for the plan', async () => {
        const store = await edit()
        expect(screen.queryByText(RESTORED)).toBeNull()
        await user.clear(field('Plan name'))
        await user.type(video(), 'https://youtu.b')
        store.get.mockReturnValue(new Promise(() => {}))
        await reload()

        expect(screen.getByText(RESTORED).getAttribute('role')).toBe('status')
        expect(field('Plan name').value).toBe('')
        expect(video().value).toBe('https://youtu.b')
        expect(closingAsks()).toBe(true)

        await user.type(field('Plan name'), 'N')
        expect(screen.queryByText(RESTORED)).toBeNull()
    })

    test('without changes nothing is restored', async () => {
        await edit()
        await reload()
        expect(screen.queryByText(RESTORED)).toBeNull()
        expect(closingAsks()).toBe(false)
    })

    test('nothing is restored after a save', async () => {
        const store = await edit()
        await user.type(field('Plan name'), '!')
        await save(store)
        await click('Edit')
        expect((await planName()).value).toBe('Mine!')
        expect(screen.queryByText(RESTORED)).toBeNull()
        expect(sessionStorage).toHaveLength(0)
    })

    test('changes are kept until leaving without saving is agreed', async () => {
        await edit()
        await user.type(field('Plan name'), '!')
        confirm.mockReturnValue(false)
        await click('My plans')
        await reload()
        expect(field('Plan name').value).toBe('Mine!')

        confirm.mockReturnValue(true)
        await click('My plans')
        await screen.findByRole('heading', {name: 'My plans'})
        expect(sessionStorage).toHaveLength(0)
        act(() => { location.hash = '#/edit/a' })
        expect((await planName()).value).toBe('Mine')
    })

    test('changes come back only for their owner', async () => {
        const alices = await edit()
        await user.type(field('Plan name'), '!')
        cleanup()
        const bobs = memoryStore([{...mine(), name: 'Bob\'s'}])
        setSession('signedIn', bobs, 'bob')
        render(<App/>)
        expect((await planName()).value).toBe('Bob\'s')
        expect(screen.queryByText(RESTORED)).toBeNull()

        setSession('signedOut')
        setSession('signedIn', alices, 'alice')
        expect(field('Plan name').value).toBe('Mine!')
        expect(screen.getByText(RESTORED)).toBeTruthy()
    })

    test('a change made elsewhere is still noticed', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'My version')
        store.saved.set('a', elsewhere())
        await reload()
        await click('Save')
        await conflict()
        expect(store.saved.get('a')).toEqual(elsewhere())
    })

    test('an own save that went through is still known', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'First')
        landButTimeOut(store)
        await click('Save')
        await timedOut()
        await reload()
        await fill(field('Plan name'), 'Second')
        expect((await save(store)).name).toBe('Second')
    })

    test.each(['new', 'its ID'])('a new plan is the same one, at #/edit/%s', async (page) => {
        const store = memoryStore()
        setSession('signedIn', store)
        open('#/edit/new')
        await fill(field('Plan name'), 'Fresh')
        landButTimeOut(store)
        await click('Save')
        await timedOut()
        const [id] = store.saved.keys()
        if (page !== 'new') history.replaceState(null, '', `#/edit/${id}`)
        await reload()
        expect(screen.getByText(RESTORED)).toBeTruthy()

        await fill(field('Plan name'), 'Fresher')
        await click('Save')
        await opened(id)
        expect([...store.saved.values()].map((plan) => plan.name)).toEqual(['Fresher'])
        expect(sessionStorage).toHaveLength(0)
    })

    test('edits being saved as a new plan stay with that plan', async () => {
        const store = await edit()
        await fill(field('Plan name'), 'My version')
        store.saved.set('a', elsewhere())
        await click('Save')
        await conflict()
        landButTimeOut(store)
        await click('Save mine as a new plan')
        await timedOut()
        await reload()
        expect(screen.getByRole('heading', {level: 1}).textContent).toBe('New plan')
        await click('Save')
        await waitFor(() => expect(location.hash).toMatch(/^#\/plan\//))
        expect([...store.saved.values()].map((plan) => plan.name)).toEqual(['Changed elsewhere', 'My version'])
    })

    test('blocked storage does not get in the way', async () => {
        const blocked = () => { throw new DOMException('no', 'SecurityError') }
        vi.stubGlobal('sessionStorage', {getItem: blocked, setItem: blocked, removeItem: blocked})
        const store = await edit()
        await user.type(field('Plan name'), '!')
        expect((await save(store)).name).toBe('Mine!')
    })
})

describe('duplicating', () => {
    test('a day comes after the original, open, with the next number', async () => {
        const store = await edit()
        await click('Duplicate Day 1')
        expect(field('Day name').value).toBe('Day 3')
        const saved = await save(store)
        expect(saved.days.map(({name}) => name)).toEqual(['Day 1', 'Day 3', 'Day 2'])
        expect(names(saved)).toEqual([[['Squat'], ['Fly', 'Dip']], [['Squat'], ['Fly', 'Dip']], [['Run']]])
        const ids = saved.days.flatMap((d) => [d.id, ...d.movements.flatMap((m) => [m.id, ...m.exercises.map((e) => e.id)])])
        expect(new Set(ids).size).toBe(ids.length)
    })

    test('a movement comes after the original, open and focused', async () => {
        const store = await edit()
        await click('Duplicate movement 1')
        expect(focused()).toBe('Movement 2')
        await fill(field('Exercise name'), 'Lunge')
        expect(names(await save(store))[0]).toEqual([['Squat'], ['Lunge'], ['Fly', 'Dip']])
    })

    test('stops at the largest number of days', async () => {
        const plan = mine()
        plan.days = Array.from({length: 14}, (_, i) => ({id: `x${i}`, name: `Day ${i + 1}`, info: '', movements: []}))
        await edit(plan)
        expect(button('Duplicate Day 1').disabled).toBe(true)
    })
})
