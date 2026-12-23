import {afterEach, expect, test, vi} from 'vitest'
import type {PlanContent} from '../types/plan'
import {keepDrawings} from './keep_drawings'
import {loadLibrary} from './library'

vi.mock('./library', async (importOriginal) => ({
    ...await importOriginal<typeof import('./library')>(),
    loadLibrary: vi.fn(),
}))

afterEach(() => { vi.unstubAllGlobals() })

const plan: PlanContent = {
    name: '', description: '', days: [{
        id: 'd', name: '', info: '', movements: [{
            id: 'm', exercises: ['0001', '0001', null].map((libraryId, i) => ({id: `${i}`, name: '', repeat: '', libraryId, video: null})),
        }],
    }],
}
const entry = (id: string) => ({id, title: '', primary: [], secondary: [], equipment: [], svg: [`svg/${id}-a.svg`, `svg/${id}-b.svg`]})

test('downloads the drawings of the plan that are missing, and only those', async () => {
    vi.mocked(loadLibrary).mockResolvedValue([entry('0001'), entry('0002')])
    const add = vi.fn().mockRejectedValue(new Error('offline'))
    const match = vi.fn(async (url: string) => url.endsWith('-a.svg') ? {} : undefined)
    vi.stubGlobal('caches', {open: async () => ({add, match})})
    await keepDrawings(plan)
    expect(add.mock.calls).toEqual([['/workout-plan/library/svg/0001-b.svg']])
})

test('does nothing where there is no cache, and survives a library that does not load', async () => {
    vi.mocked(loadLibrary).mockReset().mockRejectedValue(new Error('offline'))
    await keepDrawings(plan)
    expect(loadLibrary).not.toHaveBeenCalled()
    vi.stubGlobal('caches', {})
    await expect(keepDrawings(plan)).resolves.toBeUndefined()
})
