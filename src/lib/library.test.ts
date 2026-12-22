import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {drawingUrls, type LibraryExercise, muscleLabel, searchLibrary} from './library'

// the generated files, read from disk as text (the project has no Node types for node:fs)
import indexJson from '../../public/library/index.json?raw'
import stepsJson from '../../public/library/steps.json?raw'

const all: LibraryExercise[] = JSON.parse(indexJson)
const drawings = import.meta.glob<string>('../../public/library/svg/*.svg', {query: '?raw', import: 'default', eager: true})
const ids = (found: LibraryExercise[]) => found.map(e => e.id)

describe('searchLibrary', () => {
    test('puts the exact title first', () => {
        expect(searchLibrary(all, 'barbell squat', null)[0].id).toBe('0122')
        // a longer title that matches, Crunches with Legs on Stability Ball, comes earlier in the index
        expect(searchLibrary(all, 'crunches', null)[0].id).toBe('0291')
    })

    test('takes words in any order', () => {
        expect(ids(searchLibrary(all, 'squat barbell', null))).toContain('0122')
    })

    test('ignores case and hyphens', () => {
        expect(ids(searchLibrary(all, 'PUSH-UP', null))).toContain('0077')
    })

    test('needs every word', () => {
        expect(ids(searchLibrary(all, 'squat dumbbell', null))).not.toContain('0122')
    })

    test('filters by the primary muscle', () => {
        const chest = searchLibrary(all, '', 'Chest')
        expect(chest.length).toBeGreaterThan(0)
        expect(chest.every(e => e.primary.includes('pectoralis major'))).toBe(true)
    })

    test('treats both calf muscles as Calves', () => {
        const calves = searchLibrary(all, '', 'Calves')
        expect(calves).toEqual(all.filter(e => e.primary.includes('gastrocnemius') || e.primary.includes('soleus')))
    })

    test('combines the query and the muscle', () => {
        expect(ids(searchLibrary(all, 'barbell squat', 'Quads'))).toContain('0122')
        expect(searchLibrary(all, 'barbell squat', 'Chest')).toEqual([])
    })

    test('returns everything for an empty query', () => {
        expect(searchLibrary(all, '  ', null)).toEqual(all)
    })

    test('returns nothing when no title matches', () => {
        expect(searchLibrary(all, 'zzz', null)).toEqual([])
    })

    test('does not treat a Persian query as empty', () => {
        expect(searchLibrary(all, 'اسکوات', null)).toEqual([])
    })
})

test('muscleLabel names the muscles it knows and passes others through', () => {
    expect(muscleLabel('quadriceps')).toBe('Quads')
    expect(muscleLabel('ischiocrural muscles')).toBe('Hamstrings')
    expect(muscleLabel('unknown muscle')).toBe('unknown muscle')
    expect(muscleLabel('constructor')).toBe('constructor')
})

test('drawingUrls puts the base path before each drawing, relaxation first', () => {
    const squat = all.find(e => e.id === '0122')!
    expect(drawingUrls(squat)).toEqual([
        '/workout-plan/library/svg/0122-relaxation.svg',
        '/workout-plan/library/svg/0122-tension.svg',
    ])
})

describe('loading', () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>()
    const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status})
    // a fresh module for each test, so nothing is cached yet
    const freshLibrary = () => {
        vi.resetModules()
        return import('./library')
    }

    beforeEach(() => {
        fetchMock.mockReset()
        vi.stubGlobal('fetch', fetchMock)
    })
    afterEach(() => vi.unstubAllGlobals())

    test('loadLibrary fetches the index once', async () => {
        fetchMock.mockImplementation(async () => respond(all))
        const {loadLibrary} = await freshLibrary()

        const [first, second] = await Promise.all([loadLibrary(), loadLibrary()])

        expect(first).toEqual(all)
        expect(second).toBe(first)
        expect(await loadLibrary()).toBe(first)
        expect(fetchMock.mock.calls).toEqual([['/workout-plan/library/index.json']])
    })

    test.each([
        ['the network fails', () => Promise.reject(new TypeError('offline'))],
        ['the server answers with an error', async () => respond([], 503)],
        ['the file is not JSON', async () => new Response('<!doctype html>')],
    ])('loadLibrary retries on the next call when %s', async (_, failure) => {
        fetchMock.mockImplementationOnce(failure).mockImplementation(async () => respond(all))
        const {loadLibrary} = await freshLibrary()

        await expect(loadLibrary()).rejects.toThrow()
        await expect(loadLibrary()).resolves.toEqual(all)
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    test('loadSteps fetches steps.json once for all exercises', async () => {
        const steps: Record<string, string[]> = JSON.parse(stepsJson)
        fetchMock.mockImplementation(async () => respond(steps))
        const {loadSteps} = await freshLibrary()

        expect(await loadSteps('0122')).toEqual(steps['0122'])
        expect(await loadSteps('0077')).toEqual(steps['0077'])
        expect(await loadSteps('9999')).toEqual([])
        expect(fetchMock.mock.calls).toEqual([['/workout-plan/library/steps.json']])
    })

    test('loadSteps retries after a failed load', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('offline'))
            .mockImplementation(async () => respond({'0122': ['Squat.']}))
        const {loadSteps} = await freshLibrary()

        await expect(loadSteps('0122')).rejects.toThrow('offline')
        await expect(loadSteps('0122')).resolves.toEqual(['Squat.'])
    })
})

test('every drawing named in the index is on disk', () => {
    const names = all.flatMap(e => e.svg)
    expect(all).toHaveLength(269)
    expect(names).toHaveLength(537)
    for (const name of names) expect(drawings[`../../public/library/${name}`], name).toContain('<svg')
})
