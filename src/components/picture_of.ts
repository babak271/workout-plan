import {isAllowedEmbed} from '../lib/video.ts'
import type {Exercise, Movement} from '../types/plan.ts'

/** The drawing of an exercise, and the video to have a picture of without one */
export const exercisePicture = ({libraryId, video}: Exercise) => ({
    libraryId,
    video: video && isAllowedEmbed(video) ? video : null,
})

export const hasPicture = (exercise: Exercise): boolean =>
    Object.values(exercisePicture(exercise)).some(Boolean)

/** The exercise whose drawing grows when the movement is opened */
export const firstDrawn = ({exercises}: Movement): Exercise | undefined => exercises.find(({libraryId}) => libraryId)

/** The sets and reps of a whole combo: many plans only say them at its first exercise. Null if they differ. */
export function sharedRepeat({exercises}: Movement): string | null {
    const repeats = new Set(exercises.map(({repeat}) => repeat).filter(Boolean))
    return repeats.size > 1 ? null : [...repeats].join('')
}
