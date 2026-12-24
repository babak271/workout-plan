import {describe, expect, test, vi} from 'vitest'
import type {Exercise, PlanContent} from '../types/plan'
import {copyContent, copyName, emptyPlan, fingerprint, LIMITS, move, newId, parseContent, parseDraft} from './plan'

const exercise = (over: Partial<Exercise> = {}): Exercise => ({
    id: newId(),
    name: 'Squat',
    repeat: '3x10',
    libraryId: '0122',
    video: 'https://www.youtube.com/embed/AQjvdYAM7Q8',
    ...over,
})

const plan = (first: Exercise = exercise()): PlanContent => ({
    name: 'Plan',
    description: 'About',
    days: [{
        id: newId(),
        name: 'Day 1',
        info: 'Legs',
        movements: [{id: newId(), exercises: [first, exercise({name: 'اسکوات', libraryId: null, video: null})]}],
    }],
})

const withoutIds = (value: unknown) =>
    JSON.parse(JSON.stringify(value, (key, v) => key === 'id' ? undefined : v))

const ids = (c: PlanContent) => c.days.flatMap((d) =>
    [d.id, ...d.movements.flatMap((m) => [m.id, ...m.exercises.map((e) => e.id)])])

test('newId makes distinct v4 UUIDs without crypto.randomUUID', () => {
    // browsers only offer randomUUID on https and localhost
    vi.stubGlobal('crypto', {getRandomValues: crypto.getRandomValues.bind(crypto)})
    try {
        const made = Array.from({length: 100}, newId)
        for (const id of made) {
            expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
        }
        expect(new Set(made).size).toBe(made.length)
    } finally {
        vi.unstubAllGlobals()
    }
})

test('emptyPlan is "My plan" with one empty day', () => {
    expect(withoutIds(emptyPlan())).toEqual({
        name: 'My plan',
        description: '',
        days: [{name: 'Day 1', info: '', movements: []}],
    })
})

test('copyContent changes every id and nothing else', () => {
    const original = plan()
    const before = structuredClone(original)
    const copy = copyContent(original)

    expect(withoutIds(copy)).toEqual(withoutIds(original))
    expect(new Set([...ids(original), ...ids(copy)]).size).toBe(ids(original).length * 2)

    copy.days[0].movements[0].exercises[0].name = 'Changed'
    copy.days[0].movements.pop()
    expect(original).toEqual(before)
})

describe('parseContent', () => {
    test('accepts emptyPlan(), a plan with no days and a full plan', () => {
        for (const content of [emptyPlan(), {...emptyPlan(), days: []}, plan()]) {
            expect(parseContent(content)).toEqual(content)
        }
    })

    test('keeps instructions, and adds none to a plan from before there were any', () => {
        const content = plan(exercise({instructions: 'Stand up.'}))
        expect(parseContent(content)).toEqual(content)
        const [first] = parseContent(plan())!.days[0].movements[0].exercises
        expect('instructions' in first).toBe(false)
    })

    test('drops unknown fields at every level', () => {
        const content = plan()
        const extra = JSON.parse(JSON.stringify(content, (_key, v) =>
            v && typeof v === 'object' && !Array.isArray(v) ? {...v, ownerEmail: 'a@b.c'} : v))
        expect(parseContent(extra)).toEqual(content)
    })

    const day = plan().days[0]
    const movement = day.movements[0]
    const times = <T>(n: number, value: T): T[] => Array<T>(n).fill(value)
    const text = (n: number) => 'a'.repeat(n)

    // each builds a plan with one value at the given size
    const sized: [string, number, (n: number) => unknown][] = [
        ['plan name', LIMITS.name, (n) => ({...plan(), name: text(n)})],
        ['description', LIMITS.info, (n) => ({...plan(), description: text(n)})],
        ['day name', LIMITS.name, (n) => ({...plan(), days: [{...day, name: text(n)}]})],
        ['day info', LIMITS.info, (n) => ({...plan(), days: [{...day, info: text(n)}]})],
        ['exercise name', LIMITS.name, (n) => plan(exercise({name: text(n)}))],
        ['repeat', LIMITS.repeat, (n) => plan(exercise({repeat: text(n)}))],
        ['instructions', LIMITS.instructions, (n) => plan(exercise({instructions: text(n)}))],
        ['days', LIMITS.days, (n) => ({...plan(), days: times(n, day)})],
        ['movements', LIMITS.movements, (n) => ({...plan(), days: [{...day, movements: times(n, movement)}]})],
        ['exercises', LIMITS.exercises,
            (n) => ({...plan(), days: [{...day, movements: [{...movement, exercises: times(n, exercise())}]}]})],
    ]

    test.each(sized)('limits %s to %i', (_label, limit, build) => {
        expect(parseContent(build(limit))).not.toBeNull()
        expect(parseContent(build(limit + 1))).toBeNull()
    })

    test.each<[string, unknown]>([
        ['null', null],
        ['a string', 'plan'],
        ['{}', {}],
        ['days that are not a list', {...plan(), days: 'x'}],
        ['a missing description', {...plan(), description: undefined}],
        ['a null day', {...plan(), days: [null]}],
        ['a day without an id', {...plan(), days: [{...day, id: undefined}]}],
        ['movements that are not a list', {...plan(), days: [{...day, movements: {}}]}],
        ['a movement without exercises', {...plan(), days: [{...day, movements: [{id: 'm'}]}]}],
        ['a numeric exercise name', plan({...exercise(), name: 5} as unknown as Exercise)],
    ])('rejects %s', (_label, raw) => expect(parseContent(raw)).toBeNull())

    test.each(['https://evil.com/embed/x', 42, undefined])(
        'removes the foreign video %s but keeps the exercise', (video) => {
            const parsed = parseContent(plan(exercise({video: video as string})))
            expect(parsed?.days[0].movements[0].exercises[0]).toMatchObject({name: 'Squat', video: null})
        })

    test.each(['122', '01220', 'abcd', '../x', 122, undefined])('removes the library id %s', (libraryId) => {
        const parsed = parseContent(plan(exercise({libraryId: libraryId as string})))
        expect(parsed?.days[0].movements[0].exercises[0]).toMatchObject({name: 'Squat', libraryId: null})
    })
})

describe('parseDraft', () => {
    test('keeps an unfinished draft as it was', () => {
        const draft = {...plan(exercise({name: '', video: 'https://youtu.b'})), name: ''}
        expect(parseDraft(draft)).toEqual(draft)
    })

    test('refuses what is not a plan', () => {
        for (const raw of [null, 'x', {}, {...plan(), days: [null]}]) expect(parseDraft(raw)).toBeNull()
    })

    test('a video that is not text is dropped', () => {
        const parsed = parseDraft(plan(exercise({video: 5 as unknown as string})))
        expect(parsed?.days[0].movements[0].exercises[0].video).toBeNull()
    })
})

describe('fingerprint', () => {
    const shown = plan()

    test('is the same for the same content, whatever else comes with it', () => {
        const {name, description, days} = shown
        expect(fingerprint({updatedAt: 1, days, description, name, shareId: 'x'})).toBe(fingerprint(shown))
    })

    test('differs for other content, also between malformed ones', () => {
        const all = [shown, {...shown, name: 'Other'}, {...shown, days: 'x'}, {...shown, days: 'y'}, undefined]
        expect(new Set(all.map(fingerprint)).size).toBe(all.length)
    })
})

describe('move', () => {
    const list = ['a', 'b', 'c']

    test('moves an item without changing the original list', () => {
        expect(move(list, 0, 2)).toEqual(['b', 'c', 'a'])
        expect(move(list, 2, 0)).toEqual(['c', 'a', 'b'])
        expect(list).toEqual(['a', 'b', 'c'])
    })

    test.each([[0, 3], [0, -1], [3, 0], [-1, 0]])('leaves the list alone for %i to %i', (from, to) => {
        expect(move(list, from, to)).toEqual(list)
    })
})

describe('copyName', () => {
    test.each([
        ['Push', [], 'Push 2'],
        ['Push', ['Push', 'Push 2'], 'Push 3'],
        ['Week 1', ['Week 1'], 'Week 2'],
        ['Day 1', ['Day 1', 'Day 2'], 'Day 3'],
        ['روز ۹', [], 'روز ۱۰'],
        ['5x5', [], '5x5 2'],
        ['7', [], '8'],
    ])('%s, with %j taken, gives %s', (name, taken, copy) => {
        expect(copyName(name, taken)).toBe(copy)
    })

    test('stays within the longest name', () => {
        const copy = copyName('x'.repeat(LIMITS.name), [])
        expect(copy).toHaveLength(LIMITS.name)
        expect(copy.endsWith('2')).toBe(true)
    })
})
