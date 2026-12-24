import {useEffect, useRef} from 'react'
import classNames from 'classnames'
import {pickExercise} from '../lib/draft.ts'
import {drawingUrls, type LibraryExercise, loadLibrary, muscleLabel, searchLibrary} from '../lib/library.ts'
import {LIMITS} from '../lib/plan.ts'
import {useLayout} from '../lib/useLayout.ts'
import {useLoad} from '../lib/useLoad.ts'
import type {Exercise} from '../types/plan.ts'
import Button from './button.tsx'
import Dialog from './dialog.tsx'
import Icon from './icon.tsx'
import {ErrorWithRetry, Notice, Waiting} from './notices.tsx'
import TextField from './text_field.tsx'

/** What the library is searched for */
export interface Search {
    text: string
    muscle: string
}

interface ExercisePickerProps {
    /** the exercise to find another drawing for; without it, picking makes a new one */
    current?: Exercise
    search: Search
    onSearch: (search: Search) => void
    onPick: (exercise: Exercise) => void
    onClose: () => void
}

const NOTHING_YET: LibraryExercise[] = []

const muscleNames = ({primary}: LibraryExercise) => [...new Set(primary.map(muscleLabel))]

/** Picks an exercise from the library, or takes a typed name, which works without the library too. For `current`, only the picture. */
export default function ExercisePicker({current, search, onSearch, onPick, onClose}: ExercisePickerProps) {
    const load = useLoad(loadLibrary)
    const {text, muscle} = search
    const searchField = useRef<HTMLInputElement>(null)

    const library = load.state === 'done' ? load.value : NOTHING_YET
    const muscles = [...new Set(library.flatMap(muscleNames))].sort()
    const found = searchLibrary(library, text, muscle || null)
    const pick = (choice: LibraryExercise | string) => onPick(pickExercise(choice, library, current))

    const title = current ? 'Choose a picture' : 'Add exercise'
    const phone = useLayout() === 'phone'
    useEffect(() => {
        if (!phone) searchField.current?.focus() // the window does it on a phone
    }, [phone])

    const content = (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 lg:grid-cols-2">
                <TextField
                    ref={searchField}
                    label={current ? 'Search' : 'Search or type a name'}
                    value={text}
                    maxLength={LIMITS.name}
                    onChange={(value) => onSearch({...search, text: value})}
                />
                {load.state === 'done' && (
                    <label>
                        <span className="block pb-1.5 text-sm font-semibold">Muscle</span>
                        <select
                            className="min-h-12 w-full rounded-xl border-2 border-ink bg-white px-3 text-[1.0625rem]"
                            value={muscle}
                            onChange={(event) => onSearch({...search, muscle: event.target.value})}
                        >
                            <option value="">All muscles</option>
                            {muscles.map((name) => <option key={name}>{name}</option>)}
                        </select>
                    </label>
                )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
                {current
                    ? <Button onClick={() => onPick({...current, libraryId: null})}>No picture</Button>
                    : <Button disabled={!text.trim()} onClick={() => pick(text)}>Use this name</Button>}
                {load.state === 'done' && (
                    <p role="status" className="text-[0.9375rem]">
                        {found.length} {found.length === 1 ? 'exercise' : 'exercises'}
                    </p>
                )}
            </div>
            {load.state === 'loading' && <Waiting>Loading exercises…</Waiting>}
            {load.state === 'failed' && (
                <ErrorWithRetry message="The exercise library didn't load." onRetry={load.retry}/>
            )}
            {load.state === 'done' && found.length === 0 && (
                <Notice><p>Nothing found.{!current && ' You can use your own name instead.'}</p></Notice>
            )}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
                {found.map((entry) => {
                    const chosen = entry.id === current?.libraryId
                    return (
                        <li key={entry.id}>
                            <button
                                type="button"
                                aria-current={chosen || undefined}
                                className={classNames(
                                    'flex h-full w-full cursor-pointer flex-col items-center gap-2 rounded-xl border-2 px-2 py-2.5 text-center hover:border-ink',
                                    chosen ? 'border-ink bg-day-3/40' : 'border-[#ddd9e2]',
                                )}
                                onClick={() => pick(entry)}
                            >
                                <img src={drawingUrls(entry)[0]} alt="" loading="lazy" className="h-30 w-full object-contain mix-blend-multiply"/>
                                <span className="text-[0.9375rem] leading-tight font-semibold">{entry.title}</span>
                                {' '}
                                <span className="text-[0.8125rem]">{muscleNames(entry).join(', ')}</span>
                            </button>
                        </li>
                    )
                })}
            </ul>
        </div>
    )

    if (phone) {
        return (
            <Dialog title={title} onClose={onClose} initialFocus={searchField} page>
                <div className="flex flex-col gap-4 px-5 pb-8">
                    <h2 className="display text-[1.75rem]">{title}</h2>
                    {content}
                </div>
            </Dialog>
        )
    }
    return (
        <section
            aria-label={title}
            className="flex flex-col gap-4 p-7"
            onKeyDown={(event) => event.key === 'Escape' && onClose()}
        >
            <div className="flex items-center justify-between gap-3">
                <h2 className="display text-[1.75rem]">{title}</h2>
                <button
                    type="button"
                    aria-label="Close"
                    className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-ink hover:bg-ink/10"
                    onClick={onClose}
                >
                    <Icon name="close"/>
                </button>
            </div>
            {content}
        </section>
    )
}
