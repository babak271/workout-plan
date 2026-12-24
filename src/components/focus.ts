import {flushSync} from 'react-dom'

/**
 * Element IDs, in the editor unless they say otherwise, that get the focus after a change.
 * Each day, movement and exercise also has an element with its own ID, focused when a neighbour is removed.
 */
export const focusIds = {
    /** the button that opens a movement of the plan being followed */
    row: (movementId: string) => `${movementId}-row`,
    addDay: 'add-day',
    dayName: (dayId: string) => `${dayId}-name`,
    addMovement: (dayId: string) => `${dayId}-add`,
    addExercise: (movementId: string) => `${movementId}-add`,
    repeat: (exerciseId: string) => `${exerciseId}-repeat`,
    picture: (exerciseId: string) => `${exerciseId}-picture`,
    up: (itemId: string) => `${itemId}-up`,
    down: (itemId: string) => `${itemId}-down`,
}

/** Makes a change, then focuses the first of the elements with these IDs that is there and enabled. */
export function changeThenFocus(change: () => void, ...ids: string[]) {
    flushSync(change)
    ids.map((id) => document.getElementById(id))
        .find((element) => element && !element.matches(':disabled'))
        ?.focus()
}
