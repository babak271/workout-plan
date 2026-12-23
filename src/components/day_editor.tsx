import {dayTitle, hasExercises, newMovement, replaceItem} from '../lib/draft.ts'
import {LIMITS} from '../lib/plan.ts'
import type {Day} from '../types/plan.ts'
import Button from './button.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import ItemButtons from './item_buttons.tsx'
import MovementEditor from './movement_editor.tsx'
import TextField from './text_field.tsx'

interface DayEditorProps {
    /** all days of the plan */
    days: Day[]
    index: number
    onChange: (days: Day[]) => void
    open: boolean
    onToggle: () => void
    /** show what is missing or wrong */
    checked: boolean
}

/** One day of the plan, which opens and closes, because a whole plan is long on a phone */
export default function DayEditor({days, index, onChange, open, onToggle, checked}: DayEditorProps) {
    const day = days[index]
    const {id, name, info, movements} = day
    const title = dayTitle(day, index)
    const addMovementId = focusIds.addMovement(id)
    const set = (fields: Partial<Day>) => onChange(replaceItem(days, {...day, ...fields}))

    const addMovement = () => {
        const movement = newMovement()
        changeThenFocus(() => set({movements: [...movements, movement]}), focusIds.addExercise(movement.id))
    }

    return (
        <section aria-label={title} className="rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center">
                <h2 className="min-w-0 grow">
                    <button
                        id={id}
                        type="button"
                        aria-expanded={open}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-2 py-2 pl-3 text-left text-lg"
                        onClick={onToggle}
                    >
                        <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 ${open ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M9 5l7 7-7 7"/>
                        </svg>
                        <bdi className="truncate">{title}</bdi>
                    </button>
                </h2>
                <ItemButtons
                    list={days}
                    index={index}
                    onChange={onChange}
                    name={title}
                    loses={hasExercises(movements) ? 'Its exercises will be removed too.' : undefined}
                    emptyFocusId={focusIds.addDay}
                />
            </div>
            {open && (
                <div className="flex flex-col gap-3 p-3 pt-1">
                    <TextField
                        id={focusIds.dayName(id)}
                        label="Day name"
                        value={name}
                        maxLength={LIMITS.name}
                        onChange={(value) => set({name: value})}
                    />
                    <TextField
                        label="Notes for this day (optional)"
                        value={info}
                        maxLength={LIMITS.info}
                        multiline
                        onChange={(value) => set({info: value})}
                    />
                    {movements.map((movement, i) => (
                        <MovementEditor
                            key={movement.id}
                            movements={movements}
                            index={i}
                            onChange={(next) => set({movements: next})}
                            checked={checked}
                            addMovementId={addMovementId}
                        />
                    ))}
                    <Button id={addMovementId} disabled={movements.length >= LIMITS.movements} onClick={addMovement}>
                        Add movement
                    </Button>
                </div>
            )}
        </section>
    )
}
