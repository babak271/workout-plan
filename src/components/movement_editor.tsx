import {useState} from 'react'
import classNames from 'classnames'
import {exerciseProblems, replaceItem, tidyVideo} from '../lib/draft.ts'
import {joinSteps} from '../lib/instructions.ts'
import {copyMovement, LIMITS} from '../lib/plan.ts'
import {useLayout} from '../lib/useLayout.ts'
import {useLibrarySteps} from '../lib/useLibrarySteps.ts'
import type {Exercise, Movement} from '../types/plan.ts'
import Button from './button.tsx'
import {LibraryDrawing} from './drawing.tsx'
import ExercisePicker, {type Search} from './exercise_picker.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import Icon from './icon.tsx'
import ItemButtons from './item_buttons.tsx'
import TextField from './text_field.tsx'

/** The open library */
export interface Picking extends Search {
    /** the exercise to find a picture for, or 'new' to add one */
    exerciseId: string
}

interface MovementEditorProps {
    /** all movements of the day */
    movements: Movement[]
    index: number
    /** `openId` is the movement to have open afterwards */
    onChange: (movements: Movement[], openId?: string) => void
    /** show what is missing or wrong */
    checked: boolean
    addMovementId: string
    /** held outside, because a change of layout makes this component anew */
    picking: Picking | null
    onPicking: (picking: Picking | null) => void
}

/** The fields of a movement, or in their place the library, which covers the whole screen on a phone */
export default function MovementEditor(
    {movements, index, onChange, checked, addMovementId, picking, onPicking}: MovementEditorProps,
) {
    const phone = useLayout() === 'phone'
    const movement = movements[index]
    const {id, exercises} = movement
    const name = `movement ${index + 1}`
    const setExercises = (next: Exercise[]) => onChange(replaceItem(movements, {...movement, exercises: next}))

    const current = exercises.find((exercise) => exercise.id === picking?.exerciseId)
    const openerId = current ? focusIds.picture(current.id) : focusIds.addExercise(id)
    const openPicker = (exerciseId: string) => onPicking({exerciseId, text: '', muscle: ''})
    const picker = picking !== null && (
        <ExercisePicker
            current={current}
            search={picking}
            onSearch={(search) => onPicking({...picking, ...search})}
            onClose={() => changeThenFocus(() => onPicking(null), openerId)}
            onPick={(picked) => changeThenFocus(() => {
                onPicking(null)
                setExercises(current ? replaceItem(exercises, picked) : [...exercises, picked])
            }, current ? openerId : focusIds.repeat(picked.id))}
        />
    )
    if (picker && !phone) return picker

    return (
        <div
            id={id}
            role="group"
            aria-label={`Movement ${index + 1}`}
            tabIndex={-1}
            className={classNames('flex flex-col gap-5 px-3.5 pt-2 pb-5 outline-none', phone ? 'bg-[color-mix(in_srgb,var(--page)_10%,white)]' : 'md:p-7')}
        >
            <div className="-me-3 flex flex-wrap items-center justify-between">
                <p className="flex items-center gap-3 text-lg font-bold">
                    Movement {index + 1}
                    {exercises.length > 1 && (
                        <span className="rounded-full border-2 border-ink px-2.5 text-[0.8125rem] font-semibold">Combo</span>
                    )}
                </p>
                <ItemButtons
                    list={movements}
                    index={index}
                    onChange={onChange}
                    name={name}
                    loses={exercises.length > 0 ? 'Its exercises will be removed too.' : undefined}
                    emptyFocusId={addMovementId}
                    copy={copyMovement}
                    max={LIMITS.movements}
                />
            </div>
            {exercises.map((exercise, i) => (
                <ExerciseEditor
                    key={exercise.id}
                    exercises={exercises}
                    index={i}
                    onChange={setExercises}
                    onPickPicture={() => openPicker(exercise.id)}
                    checked={checked}
                    addId={focusIds.addExercise(id)}
                />
            ))}
            <Button
                id={focusIds.addExercise(id)}
                className="self-start"
                aria-label={`Add exercise to ${name}`}
                disabled={exercises.length >= LIMITS.exercises}
                onClick={() => openPicker('new')}
            >
                <Icon name="plus" className="h-5 w-5"/>
                {exercises.length > 0 ? 'Add exercise to make a combo' : 'Add exercise'}
            </Button>
            {picker}
        </div>
    )
}

interface ExerciseEditorProps {
    /** all exercises of the movement */
    exercises: Exercise[]
    index: number
    onChange: (exercises: Exercise[]) => void
    onPickPicture: () => void
    checked: boolean
    addId: string
}

function ExerciseEditor({exercises, index, onChange, onPickPicture, checked, addId}: ExerciseEditorProps) {
    const [leftVideo, setLeftVideo] = useState(false)
    const exercise = exercises[index]
    const {id, name, repeat, libraryId, video} = exercise
    const title = name.trim() || `exercise ${index + 1}`
    const problems = exerciseProblems(exercise)
    const set = (fields: Partial<Exercise>) => onChange(replaceItem(exercises, {...exercise, ...fields}))

    return (
        <div id={id} role="group" aria-label={title} tabIndex={-1} className="flex flex-col gap-4 border-t-2 border-ink pt-2 outline-none">
            <div className="-me-3 flex flex-wrap items-center justify-between">
                <p className="font-semibold">Exercise {index + 1}</p>
                <ItemButtons list={exercises} index={index} onChange={onChange} name={title} emptyFocusId={addId}/>
            </div>
            <TextField
                label="Exercise name"
                value={name}
                maxLength={LIMITS.name}
                error={checked ? problems.name : undefined}
                onChange={(value) => set({name: value})}
            />
            <TextField
                id={focusIds.repeat(id)}
                label="Sets and reps"
                value={repeat}
                maxLength={LIMITS.repeat}
                onChange={(value) => set({repeat: value})}
            />
            <TextField
                label="Video link (optional)"
                inputMode="url"
                value={video ?? ''}
                error={checked || leftVideo ? problems.video : undefined}
                onChange={(value) => {
                    setLeftVideo(false)
                    set({video: value})
                }}
                onBlur={() => {
                    setLeftVideo(true)
                    const tidy = tidyVideo(video)
                    if (tidy !== video) set({video: tidy})
                }}
            />
            <div className="flex flex-wrap items-center gap-3">
                {libraryId && <LibraryDrawing libraryId={libraryId} className="h-28 w-26"/>}
                <Button
                    id={focusIds.picture(id)}
                    aria-label={libraryId ? `Change picture of ${title}` : `Add picture to ${title}`}
                    onClick={onPickPicture}
                >
                    {libraryId ? 'Change picture' : 'Add picture'}
                </Button>
            </div>
            <Instructions exercise={exercise} onChange={(instructions) => set({instructions})}/>
        </div>
    )
}

/** Starts with the library's steps, which are only stored in the plan once they are changed */
function Instructions({exercise: {libraryId, instructions}, onChange}: {
    exercise: Exercise
    onChange: (instructions: string | undefined) => void
}) {
    const library = joinSteps(useLibrarySteps(libraryId))
    const own = instructions !== undefined
    return (
        <TextField
            label="Instructions (optional)"
            value={instructions ?? library}
            maxLength={LIMITS.instructions}
            multiline
            rows={5}
            hint={own && library ? 'To get the library\'s steps back, clear this field.' : `One step per line, up to ${LIMITS.instructions} characters.`}
            onChange={(value) => onChange(value === library ? undefined : value)}
            // not while typing, or the field could not be emptied to write something else
            onBlur={() => { if (own && !instructions.trim()) onChange(undefined) }}
        />
    )
}
