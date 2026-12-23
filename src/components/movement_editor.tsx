import {useState} from 'react'
import {exerciseProblems, replaceItem, tidyVideo} from '../lib/draft.ts'
import {LIMITS} from '../lib/plan.ts'
import type {Exercise, Movement} from '../types/plan.ts'
import Button from './button.tsx'
import {Drawing} from './drawing.tsx'
import ExercisePicker from './exercise_picker.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import ItemButtons from './item_buttons.tsx'
import TextField from './text_field.tsx'

interface MovementEditorProps {
    /** all movements of the day */
    movements: Movement[]
    index: number
    onChange: (movements: Movement[]) => void
    /** show what is missing or wrong */
    checked: boolean
    addMovementId: string
}

export default function MovementEditor({movements, index, onChange, checked, addMovementId}: MovementEditorProps) {
    const [picking, setPicking] = useState(false)
    const movement = movements[index]
    const {id, exercises} = movement
    const name = `movement ${index + 1}`
    const setExercises = (next: Exercise[]) => onChange(replaceItem(movements, {...movement, exercises: next}))

    return (
        <div
            id={id}
            role="group"
            aria-label={`Movement ${index + 1}`}
            tabIndex={-1}
            className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm shadow-slate-200"
        >
            <div className="flex items-center justify-between">
                <p className="text-xs text-sky-600">
                    Movement {index + 1}
                    {exercises.length > 1 && (
                        <span className="ml-4 rounded border border-gray-400/50 px-2 py-1 text-gray-700/60">Combo</span>
                    )}
                </p>
                <ItemButtons
                    list={movements}
                    index={index}
                    onChange={onChange}
                    name={name}
                    loses={exercises.length > 0 ? 'Its exercises will be removed too.' : undefined}
                    emptyFocusId={addMovementId}
                />
            </div>
            {exercises.map((exercise, i) => (
                <ExerciseEditor
                    key={exercise.id}
                    exercises={exercises}
                    index={i}
                    onChange={setExercises}
                    checked={checked}
                    addId={focusIds.addExercise(id)}
                />
            ))}
            <Button
                id={focusIds.addExercise(id)}
                className="w-full"
                aria-label={`Add exercise to ${name}`}
                disabled={exercises.length >= LIMITS.exercises}
                onClick={() => setPicking(true)}
            >
                Add exercise
            </Button>
            {picking && (
                <ExercisePicker
                    onClose={() => setPicking(false)}
                    onPick={(exercise) => changeThenFocus(() => {
                        setPicking(false)
                        setExercises([...exercises, exercise])
                    }, focusIds.repeat(exercise.id))}
                />
            )}
        </div>
    )
}

interface ExerciseEditorProps {
    /** all exercises of the movement */
    exercises: Exercise[]
    index: number
    onChange: (exercises: Exercise[]) => void
    checked: boolean
    addId: string
}

function ExerciseEditor({exercises, index, onChange, checked, addId}: ExerciseEditorProps) {
    const [picking, setPicking] = useState(false)
    const [leftVideo, setLeftVideo] = useState(false)
    const exercise = exercises[index]
    const {id, name, repeat, libraryId, video} = exercise
    const title = name.trim() || `exercise ${index + 1}`
    const problems = exerciseProblems(exercise)
    const set = (fields: Partial<Exercise>) => onChange(replaceItem(exercises, {...exercise, ...fields}))

    return (
        <div id={id} role="group" aria-label={title} tabIndex={-1} className="mb-3 flex flex-col gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between">
                <p className="text-xs text-gray-600">Exercise {index + 1}</p>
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
                {libraryId && <Drawing libraryId={libraryId}/>}
                <Button
                    id={focusIds.picture(id)}
                    aria-label={libraryId ? `Change picture of ${title}` : `Add picture to ${title}`}
                    onClick={() => setPicking(true)}
                >
                    {libraryId ? 'Change picture' : 'Add picture'}
                </Button>
            </div>
            {picking && (
                <ExercisePicker
                    current={exercise}
                    onClose={() => setPicking(false)}
                    onPick={(picked) => changeThenFocus(() => {
                        setPicking(false)
                        set(picked)
                    }, focusIds.picture(id))}
                />
            )}
        </div>
    )
}
