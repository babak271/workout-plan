import {useRef, useState} from 'react'
import {pickExercise} from '../lib/draft.ts'
import {drawingUrls, type LibraryExercise, loadLibrary, muscleLabel, searchLibrary} from '../lib/library.ts'
import {LIMITS} from '../lib/plan.ts'
import {useLoad} from '../lib/useLoad.ts'
import type {Exercise} from '../types/plan.ts'
import Button from './button.tsx'
import Dialog from './dialog.tsx'
import {ErrorWithRetry, Notice, Waiting} from './notices.tsx'
import TextField from './text_field.tsx'

interface ExercisePickerProps {
    /** the exercise to find another drawing for; without it, picking makes a new one */
    current?: Exercise
    onPick: (exercise: Exercise) => void
    onClose: () => void
}

const NOTHING_YET: LibraryExercise[] = []

const muscleNames = ({primary}: LibraryExercise) => [...new Set(primary.map(muscleLabel))]

/** Picks an exercise from the library, or takes a typed name, which works without the library too. For `current`, only the picture. */
export default function ExercisePicker({current, onPick, onClose}: ExercisePickerProps) {
    const load = useLoad(loadLibrary)
    const [text, setText] = useState('')
    const [muscle, setMuscle] = useState('')
    const search = useRef<HTMLInputElement>(null)

    const library = load.state === 'done' ? load.value : NOTHING_YET
    const muscles = [...new Set(library.flatMap(muscleNames))].sort()
    const found = searchLibrary(library, text, muscle || null)
    const pick = (choice: LibraryExercise | string) => onPick(pickExercise(choice, library, current))

    return (
        <Dialog title={current ? 'Choose a picture' : 'Add exercise'} onClose={onClose} initialFocus={search} tall>
            <div className="flex flex-col gap-3">
                <TextField
                    ref={search}
                    label={current ? 'Search' : 'Search or type a name'}
                    value={text}
                    maxLength={LIMITS.name}
                    onChange={setText}
                />
                {current
                    ? <Button onClick={() => onPick({...current, libraryId: null})}>No picture</Button>
                    : <Button disabled={!text.trim()} onClick={() => pick(text)}>Use this name</Button>}
                {load.state === 'loading' && <Waiting>Loading exercises…</Waiting>}
                {load.state === 'failed' && (
                    <ErrorWithRetry message="The exercise library didn't load." onRetry={load.retry}/>
                )}
                {load.state === 'done' && (
                    <>
                        <label className="text-sm text-gray-600">
                            <span className="block pb-1">Muscle</span>
                            <select
                                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-gray-900"
                                value={muscle}
                                onChange={(event) => setMuscle(event.target.value)}
                            >
                                <option value="">All muscles</option>
                                {muscles.map((name) => <option key={name}>{name}</option>)}
                            </select>
                        </label>
                        <p role="status" className="text-sm text-gray-600">
                            {found.length} {found.length === 1 ? 'exercise' : 'exercises'}
                        </p>
                        {found.length === 0 && <Notice><p>Nothing found.{!current && ' You can use your own name instead.'}</p></Notice>}
                        <ul>
                            {found.map((entry) => (
                                <li key={entry.id} className="border-t border-slate-100">
                                    <button
                                        type="button"
                                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 py-2 text-left"
                                        onClick={() => pick(entry)}
                                    >
                                        <img src={drawingUrls(entry)[0]} alt="" loading="lazy" className="h-16 w-16 shrink-0 object-contain"/>
                                        <span>
                                            <span className="block text-base text-gray-900">{entry.title}</span>
                                            {' '}
                                            <span className="text-xs text-gray-600">{muscleNames(entry).join(', ')}</span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </Dialog>
    )
}
