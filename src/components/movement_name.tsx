import {Fragment} from 'react'
import type {Exercise} from '../types/plan.ts'

/** The names of a movement's exercises, for an element with dir="auto" */
export default function MovementName({exercises}: { exercises: Exercise[] }) {
    // dir="auto" skips <bdi>, so the element takes its direction from the first name, its own text
    return exercises.map((exercise, i) => i === 0 ? exercise.name : (
        // isolated, so that Persian and English names mix readably
        <Fragment key={exercise.id}>
            {' & '}
            <bdi>{exercise.name}</bdi>
        </Fragment>
    ))
}
