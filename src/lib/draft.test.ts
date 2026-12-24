import {describe, expect, test} from 'vitest'
import type {Exercise, PlanContent} from '../types/plan'
import {dayTitle, exerciseProblems, finishDraft, hasExercises, newDay, pickExercise, removeItem, replaceItem} from './draft'
import type {LibraryExercise} from './library'

const exercise = (over: Partial<Exercise> = {}): Exercise =>
    ({id: 'e1', name: 'Squat', repeat: '3×10', libraryId: null, video: null, ...over})

const plan = (exercises: Exercise[], over: Partial<PlanContent> = {}): PlanContent => ({
    name: 'Mine',
    description: '',
    days: [{id: 'd1', name: 'Day 1', info: '', movements: [{id: 'm1', exercises}]}],
    ...over,
})

const entry = (id: string, title: string): LibraryExercise =>
    ({id, title, primary: [], secondary: [], equipment: [], svg: []})
const library = [entry('0122', 'Barbell Squat'), entry('0142', 'Leg Extensions')]

describe('lists', () => {
    const list = [{id: 'a', n: 1}, {id: 'b', n: 2}]

    test('replaceItem and removeItem leave the old list and the other items alone', () => {
        const replaced = replaceItem(list, {id: 'b', n: 3})
        expect(replaced).toEqual([{id: 'a', n: 1}, {id: 'b', n: 3}])
        expect(replaced[0]).toBe(list[0])
        expect(removeItem(list, 'a')).toEqual([{id: 'b', n: 2}])
        expect(list).toEqual([{id: 'a', n: 1}, {id: 'b', n: 2}])
    })

    test('a new day gets the next number that is free', () => {
        expect(newDay([])).toMatchObject({name: 'Day 1', info: '', movements: []})
        const left = [{...newDay([]), name: 'Day 2'}, {...newDay([]), name: 'Day 3'}]
        expect(newDay(left).name).toBe('Day 4')
    })

    test('hasExercises looks into every movement', () => {
        expect(hasExercises([])).toBe(false)
        expect(hasExercises([{id: 'm', exercises: []}])).toBe(false)
        expect(hasExercises([{id: 'm', exercises: []}, {id: 'n', exercises: [exercise()]}])).toBe(true)
    })
})

describe('pickExercise', () => {
    test('from the library: its title and drawing, with nothing filled in', () => {
        expect(pickExercise(library[0], library)).toEqual(
            {id: expect.any(String), name: 'Barbell Squat', repeat: '', libraryId: '0122', video: null})
    })

    test('a typed name has no drawing', () => {
        expect(pickExercise(' حرکت من ', library)).toMatchObject({name: 'حرکت من', libraryId: null})
    })

    test('for an existing exercise keeps its id, sets and video', () => {
        const old = exercise({video: 'https://youtu.be/AQjvdYAM7Q8'})
        expect(pickExercise('Other', library, old)).toEqual({...old, name: 'Other'})
    })

    test.each([
        ['a name of their own stays', 'اسکوات', null, 'اسکوات'],
        ['the title of the old match is replaced', 'Barbell Squat', '0122', 'Leg Extensions'],
        ['an empty name is filled in', ' ', null, 'Leg Extensions'],
    ])('for an existing exercise, %s', (_, name, libraryId, expected) => {
        expect(pickExercise(library[1], library, exercise({name, libraryId})))
            .toMatchObject({name: expected, libraryId: '0142'})
    })
})

describe('checking', () => {
    test('exerciseProblems', () => {
        expect(exerciseProblems(exercise())).toEqual({})
        expect(exerciseProblems(exercise({name: ' '}))).toEqual({name: 'Give every exercise a name.'})
        expect(exerciseProblems(exercise({video: 'https://vimeo.com/1'}))).toEqual({video: 'Use a YouTube or Aparat link.'})
        expect(exerciseProblems(exercise({video: '  '}))).toEqual({})
    })

    test('dayTitle falls back to the position', () => {
        expect(dayTitle({...newDay([]), name: 'Legs'}, 1)).toBe('Legs')
        expect(dayTitle({...newDay([]), name: ' '}, 1)).toBe('Day 2')
    })

    test.each([
        ['an empty plan name', plan([], {name: ' '})],
        ['an unnamed exercise', plan([exercise({name: ''})])],
        ['a bad video link', plan([exercise({video: 'https://vimeo.com/1'})])],
    ])('finishDraft gives null for %s', (_, draft) => {
        expect(finishDraft(draft)).toBeNull()
    })

    test('finishDraft trims names, converts links, names days and drops empty movements', () => {
        const draft = plan([
            exercise({name: ' Squat ', video: 'https://youtu.be/AQjvdYAM7Q8?t=5'}),
            exercise({id: 'e2', video: ' '}),
        ], {name: ' Mine '})
        draft.days[0].name = ''
        draft.days[0].movements.push({id: 'm2', exercises: []})
        const before = structuredClone(draft)

        expect(finishDraft(draft)).toEqual({
            name: 'Mine',
            description: '',
            days: [{
                id: 'd1', name: 'Day 1', info: '',
                movements: [{
                    id: 'm1',
                    exercises: [
                        exercise({video: 'https://www.youtube.com/embed/AQjvdYAM7Q8?start=5'}),
                        exercise({id: 'e2', video: null}),
                    ],
                }],
            }],
        })
        expect(draft).toEqual(before)
    })

    test('finishDraft trims instructions, and leaves them out if there are none', () => {
        const exercises = [' Stand up. ', ' ', undefined].map((instructions) => exercise({instructions}))
        const finished = finishDraft(plan(exercises))!.days[0].movements[0].exercises
        expect(finished[0].instructions).toBe('Stand up.')
        expect(finished.slice(1).map((e) => 'instructions' in e)).toEqual([false, false])
    })

    test('a plan without days can be saved', () => {
        expect(finishDraft(plan([], {days: []}))).toMatchObject({days: []})
    })
})
