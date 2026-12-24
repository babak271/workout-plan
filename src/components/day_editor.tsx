import type {ReactNode} from 'react'
import {flushSync} from 'react-dom'
import classNames from 'classnames'
import {dayTitle, hasExercises, movementHasProblems, newMovement, replaceItem} from '../lib/draft.ts'
import {copyDay, copyName, LIMITS} from '../lib/plan.ts'
import {splitRepeat} from '../lib/repeat.ts'
import type {Day, Movement} from '../types/plan.ts'
import Button from './button.tsx'
import DayPicker from './day_picker.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import Fold from './fold.tsx'
import Icon from './icon.tsx'
import ItemButtons from './item_buttons.tsx'
import MovementName from './movement_name.tsx'
import TextField from './text_field.tsx'

interface DayEditorProps {
    /** all days of the plan */
    days: Day[]
    index: number
    /** `openId` is the day to have open afterwards */
    onChange: (days: Day[], openId?: string) => void
    onSelect: (dayId: string) => void
    addDay: ReactNode
    /** whether a phone shows the fields of the day itself */
    unfolded: boolean
    onUnfold: (unfolded: boolean) => void
    openMovementId: string | null
    /** `openId` is the movement to have open afterwards */
    onMovements: (movements: Movement[], openId?: string) => void
    onOpenMovement: (movementId: string | null) => void
    /** show what is missing or wrong */
    checked: boolean
    /** the fields of the open movement, unless they are beside the list */
    editor?: ReactNode
}

/** One day of the plan, the numbers to choose another one, and its movements as rows */
export default function DayEditor(
    {days, index, onChange, onSelect, addDay, unfolded, onUnfold, openMovementId, onMovements, onOpenMovement, checked, editor}: DayEditorProps,
) {
    const day = days[index]
    const {id, name, info, movements} = day
    const title = dayTitle(day, index)
    const set = (fields: Partial<Day>) => onChange(replaceItem(days, {...day, ...fields}))

    // a day without a name is called by its number, also as a copy
    const copyNamedDay = (day: Day): Day => ({
        ...copyDay(day),
        name: day.name.trim() && copyName(day.name, days.map((other) => other.name)),
    })

    const addMovement = () => {
        const movement = newMovement()
        changeThenFocus(() => onMovements([...movements, movement], movement.id), focusIds.addExercise(movement.id))
    }

    return (
        <section aria-label={title}>
            <div className="page-bg border-t-2 border-ink py-2">
                <DayPicker
                    days={days}
                    currentDayId={id}
                    onSelect={onSelect}
                    buttonId={(dayId) => dayId}
                    sticky={false}
                    title={<h2 dir="auto" className="display min-w-0 text-[1.75rem] break-words">{title}</h2>}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-1 pb-2">
                    {addDay}
                    <ItemButtons
                        list={days}
                        index={index}
                        onChange={onChange}
                        name={title}
                        loses={hasExercises(movements) ? 'Its exercises will be removed too.' : undefined}
                        emptyFocusId={focusIds.addDay}
                        copy={copyNamedDay}
                        max={LIMITS.days}
                    />
                </div>
            </div>
            <div className="border-t-2 border-ink">
                <Fold label="Day name and notes" summary={info} open={unfolded} onToggle={onUnfold}>
                    <div className="grid gap-4 px-5 pt-1 md:pt-4 pb-5 @md:grid-cols-2">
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
                    </div>
                </Fold>
            </div>
            <ul className="flex flex-col gap-2.5 px-3">
                {movements.map((movement, i) => {
                    const open = movement.id === openMovementId
                    return (
                        <li key={movement.id} className="overflow-clip rounded-2xl border-2 border-ink">
                            <Row
                                movement={movement}
                                number={i + 1}
                                open={open}
                                below={editor !== undefined || openMovementId === null}
                                wrong={checked && movementHasProblems(movement)}
                                onOpen={onOpenMovement}
                            />
                            {open && editor}
                        </li>
                    )
                })}
            </ul>
            <div className="px-5 py-5">
                <Button id={focusIds.addMovement(id)} disabled={movements.length >= LIMITS.movements} onClick={addMovement}>
                    <Icon name="plus" className="h-5 w-5"/>
                    Add movement
                </Button>
            </div>
        </section>
    )
}

interface RowProps {
    movement: Movement
    number: number
    open: boolean
    /** its fields open below it, and so can be closed again */
    below: boolean
    wrong: boolean
    onOpen: (movementId: string | null) => void
}

function Row({movement: {id, exercises}, number, open, below, wrong, onOpen}: RowProps) {
    const named = exercises.filter(({name}) => name.trim())
    const repeat = exercises.find((exercise) => exercise.repeat)?.repeat ?? ''
    return (
        <h3>
            <button
                type="button"
                aria-expanded={below ? open : undefined}
                aria-current={!below && open ? true : undefined}
                className={classNames(
                    'flex min-h-15 w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3.5 py-2.5 text-start focus-visible:-outline-offset-4',
                    open ? (below ? 'bg-ink text-white focus-visible:outline-white' : 'bg-white') : 'card-bg hover:bg-white/50',
                )}
                onClick={({currentTarget}) => {
                    flushSync(() => onOpen(below && open ? null : id))
                    // the fields are below it, and one that closed above took its height with it
                    if (below) currentTarget.scrollIntoView?.({block: open ? 'nearest' : 'start'})
                }}
            >
                <span dir="auto" className="min-w-0 font-semibold break-words">
                    {named.length > 0 ? <MovementName exercises={named}/> : `Movement ${number}`}
                </span>
                {wrong
                    ? <span className="flex shrink-0 items-center gap-1.5 text-sm font-bold"><Icon name="alert" className="h-5 w-5"/>To repair</span>
                    : <span dir="auto" className="display max-w-[45%] shrink-0 text-lg break-words">{splitRepeat(repeat).main}</span>}
            </button>
        </h3>
    )
}
