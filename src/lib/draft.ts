// Pure helpers for the editor. A draft is a PlanContent that may still have mistakes in it:
// empty names, empty movements, and in `video` whatever has been typed so far.
import type {Day, Exercise, Movement, PlanContent} from '../types/plan'
import type {LibraryExercise} from './library'
import {newId} from './plan'
import {parseVideoLink} from './video'

type Item = { id: string }

export const replaceItem = <T extends Item>(list: T[], item: T): T[] =>
    list.map((old) => old.id === item.id ? item : old)

export const removeItem = <T extends Item>(list: T[], id: string): T[] => list.filter((item) => item.id !== id)

/** The item that is open after a change of the list: the same one, or a neighbour if that was removed */
export function openAfter<T extends Item>(before: T[], after: T[], openId: string | null): string | null {
    if (openId === null || after.some(({id}) => id === openId)) return openId
    const index = before.findIndex(({id}) => id === openId)
    return after[Math.min(index, after.length - 1)]?.id ?? null
}

export function newDay(days: Day[]): Day {
    let number = days.length + 1
    while (days.some(({name}) => name === `Day ${number}`)) number++
    return {id: newId(), name: `Day ${number}`, info: '', movements: []}
}

export const newMovement = (): Movement => ({id: newId(), exercises: []})

export const hasExercises = (movements: Movement[]): boolean => movements.some(({exercises}) => exercises.length > 0)

export const dayTitle = ({name}: Day, index: number): string => name.trim() || `Day ${index + 1}`

/**
 * What picking a library entry, or typing a name, makes of `current`, or of a new exercise.
 * A name the person gave an exercise stays when they only pick a drawing for it.
 */
export function pickExercise(choice: LibraryExercise | string, library: LibraryExercise[], current?: Exercise): Exercise {
    const exercise = current ?? {id: newId(), name: '', repeat: '', libraryId: null, video: null}
    if (typeof choice === 'string') return {...exercise, name: choice.trim(), libraryId: null}

    const oldTitle = library.find(({id}) => id === exercise.libraryId)?.title
    const ownName = exercise.name.trim() !== '' && exercise.name !== oldTitle
    return {...exercise, name: ownName ? exercise.name : choice.title, libraryId: choice.id}
}

export const planNameProblem = (name: string): string | undefined => name.trim() ? undefined : 'Give your plan a name.'

export function exerciseProblems({name, video}: Exercise): { name?: string, video?: string } {
    const link = video?.trim() ? parseVideoLink(video) : null
    return {
        ...!name.trim() && {name: 'Give every exercise a name.'},
        ...link?.ok === false && {video: link.message},
    }
}

export const movementHasProblems = ({exercises}: Movement): boolean =>
    exercises.some((exercise) => Object.keys(exerciseProblems(exercise)).length > 0)

export const dayHasProblems = ({movements}: Day): boolean => movements.some(movementHasProblems)

/** The embed URL if the typed link is good, null if it is empty, else the text itself */
export function tidyVideo(typed: string | null): string | null {
    if (!typed?.trim()) return null
    const link = parseVideoLink(typed)
    return link.ok ? link.embed : typed
}

/** The plan to store, or null if it still has problems. */
export function finishDraft({name, description, days}: PlanContent): PlanContent | null {
    if (planNameProblem(name) || days.some(dayHasProblems)) return null
    return {
        name: name.trim(),
        description,
        days: days.map((day, index) => ({
            ...day,
            name: dayTitle(day, index),
            movements: day.movements
                .filter(({exercises}) => exercises.length > 0)
                .map((movement) => ({
                    ...movement,
                    exercises: movement.exercises.map(({instructions, ...exercise}) => ({
                        ...exercise,
                        name: exercise.name.trim(),
                        video: tidyVideo(exercise.video),
                        ...instructions?.trim() && {instructions: instructions.trim()},
                    })),
                })),
        })),
    }
}
