import {type CSSProperties, useCallback, useEffect, useRef, useState} from 'react'
import classNames from 'classnames'
import {useSession} from '../firebase/session.tsx'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useSignIn} from '../firebase/useSignIn.ts'
import {dayColor} from '../lib/colors.ts'
import {dayHasProblems, finishDraft, movementHasProblems, newDay, openAfter, planNameProblem, replaceItem} from '../lib/draft.ts'
import {rememberPlan} from '../lib/last_plan.ts'
import {fingerprint, LIMITS, newId} from '../lib/plan.ts'
import {forgetDraft, keepDraft, type StoredDraft} from '../lib/stored_draft.ts'
import {useLayout} from '../lib/useLayout.ts'
import {usePageColor} from '../lib/usePageColor.ts'
import {useRoute, useUnsavedGuard} from '../lib/useRoute.ts'
import type {Day, Movement, PlanContent} from '../types/plan.ts'
import Button from './button.tsx'
import DayEditor from './day_editor.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import Fold from './fold.tsx'
import MovementEditor, {type Picking} from './movement_editor.tsx'
import Icon from './icon.tsx'
import {ErrorText} from './notices.tsx'
import TextField from './text_field.tsx'

interface PlanEditorProps extends StoredDraft {
    /** Whose draft it is. It is never saved for anyone else. */
    ownerUid: string
    /** `content` has unsaved changes from before the page was loaded */
    restored: boolean
    /** the owner is not signed in any more, and there is nothing to lose */
    onClose: () => void
}

/** Edits a draft of the plan. Until Save, only this tab has the changes. */
export default function PlanEditor({page, id, content, known, ownerUid, restored, onClose}: PlanEditorProps) {
    const {status, store, uid, signOut} = useSession()
    const {go, setGuard} = useRoute()
    const signingIn = useSignIn({label: 'Sign in to save'})
    const {busy: saving, message, run} = useAttempt()

    const [draft, setDraft] = useState(content)
    // the plan that Save writes to, and what it may replace there: what the draft started from, and what
    // was saved from here, as an attempt that failed may have gone through all the same
    const [target, setTarget] = useState({id, known})
    // the fingerprint of what Save found instead
    const [conflict, setConflict] = useState<string | null>(null)
    // held here, so that a change of layout does not close anything
    const [openDayId, setOpenDayId] = useState<string | null>(content.days[0]?.id ?? null)
    const [openMovementId, setOpenMovementId] = useState<string | null>(content.days[0]?.movements[0]?.id ?? null)
    const [picking, setPicking] = useState<Picking | null>(null)
    // the fields that a phone folds away: the plan's, and those of one day
    const [planOpen, setPlanOpen] = useState(page === 'new')
    const [unfoldedDayId, setUnfoldedDayId] = useState<string | null>(null)
    // how often Save found a problem; from the first time on, problems are shown
    const [refusals, setRefusals] = useState(0)
    const form = useRef<HTMLDivElement>(null)
    const saveButton = useRef<HTMLButtonElement>(null)

    const dirty = restored || draft !== content
    const someoneElse = uid !== null && uid !== ownerUid
    const canSave = status === 'signedIn' && !someoneElse
    const checked = refusals > 0
    const set = (fields: Partial<PlanContent>) => setDraft({...draft, ...fields})

    const {days} = draft
    const layout = useLayout()
    const sideBySide = layout !== 'phone'
    const dayIndex = Math.max(0, days.findIndex((day) => day.id === openDayId))
    const day: Day | undefined = days[dayIndex]
    // beside the list there is always one open; below its row it can be closed
    const movement: Movement | undefined = day?.movements.find((m) => m.id === openMovementId)
        ?? (sideBySide ? day?.movements[0] : undefined)
    const color = day && dayColor(dayIndex)
    usePageColor(sideBySide ? color : undefined)

    const openMovement = (id: string | null) => {
        setOpenMovementId(id)
        if (id !== movement?.id) setPicking(null)
    }
    const openDay = (next: Day | undefined) => {
        setOpenDayId(next?.id ?? null)
        openMovement(next?.movements[0]?.id ?? null)
    }
    const setDays = (next: Day[], openId = openAfter(days, next, day?.id ?? null)) => {
        set({days: next})
        if (openId !== day?.id) openDay(next.find(({id}) => id === openId))
    }
    const setMovements = (next: Movement[], openId = openAfter(day.movements, next, movement?.id ?? null)) => {
        set({days: replaceItem(days, {...day, movements: next})})
        openMovement(openId)
    }

    const forget = useCallback(() => forgetDraft(ownerUid, page), [ownerUid, page])
    useUnsavedGuard(dirty, forget)

    useEffect(() => {
        if (dirty) keepDraft(ownerUid, {page, ...target, content: draft})
    }, [dirty, ownerUid, page, target, draft])

    useEffect(() => {
        if ((status === 'signedOut' || someoneElse) && !dirty) onClose()
    }, [status, someoneElse, dirty, onClose])

    useEffect(() => {
        if (refusals > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }, [refusals])

    // the button was disabled while saving, which takes the focus away
    useEffect(() => {
        if (message || conflict !== null) saveButton.current?.focus()
    }, [message, conflict])

    const save = ({id, known} = target) => {
        const finished = finishDraft(draft)
        if (!finished) {
            const wrong = days.find(dayHasProblems)
            if (wrong) {
                setOpenDayId(wrong.id)
                setOpenMovementId(wrong.movements.find(movementHasProblems)!.id)
            }
            if (planNameProblem(draft.name)) setPlanOpen(true)
            setPicking(null) // the library would hide what is wrong
            setRefusals(refusals + 1)
            return
        }
        if (!store || !canSave) return
        const mayReplace = [...new Set([...known, fingerprint(finished)])]
        setTarget({id, known: mayReplace})
        setConflict(null)
        let found: string | null = null
        void run(async () => {
            found = await store.save(id, finished, mayReplace)
            if (found === null) rememberPlan(id)
        }, () => {
            if (found !== null) return setConflict(found)
            setGuard(false)
            forget()
            go({page: 'plan', id}, {replace: true})
        })
    }

    const addDay = () => {
        const added = newDay(days)
        changeThenFocus(() => {
            set({days: [...days, added]})
            openDay(added)
            setUnfoldedDayId(added.id)
        }, focusIds.dayName(added.id))
    }

    const addDayButton = (
        <Button id={focusIds.addDay} disabled={days.length >= LIMITS.days} onClick={addDay}>
            <Icon name="plus" className="h-5 w-5"/>
            Add day
        </Button>
    )
    const editor = movement && (
        <MovementEditor
            key={movement.id}
            movements={day.movements}
            index={day.movements.indexOf(movement)}
            onChange={setMovements}
            checked={checked}
            addMovementId={focusIds.addMovement(day.id)}
            picking={picking}
            onPicking={(next) => {
                setPicking(next)
                setOpenMovementId(movement.id) // it may only be open because it is the first
            }}
        />
    )

    return (
        <div
            ref={form}
            className={classNames({'grid min-h-dvh grid-cols-[minmax(0,5fr)_minmax(0,6fr)]': sideBySide})}
        >
            <div className="@container">
                <div className="page-bg sticky top-0 z-9 flex flex-col gap-2 border-b-2 border-ink px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h1 className="display text-[1.75rem]">{target.id === page ? 'Edit plan' : 'New plan'}</h1>
                        {status !== 'signedIn'
                            ? <Button primary disabled={!signingIn.onClick} onClick={signingIn.onClick}>{signingIn.label}</Button>
                            : someoneElse
                            ? <Button primary onClick={() => run(signOut)}>Sign out to switch</Button>
                            : <Button ref={saveButton} primary disabled={saving} onClick={() => save()}>{saving ? 'Saving…' : 'Save'}</Button>}
                    </div>
                    {someoneElse && dirty && (
                        <ErrorText>These changes belong to another account. Sign in with that account to save them.</ErrorText>
                    )}
                    {/* always there, or screen readers miss what appears in it */}
                    <p role="status" className="text-[0.9375rem] empty:-mt-2">
                        {restored && draft === content && 'Your unsaved changes were restored.'}
                    </p>
                    {message && <ErrorText>{message}</ErrorText>}
                    {canSave && conflict !== null && (
                        <>
                            <ErrorText>This plan was changed on another device.</ErrorText>
                            <div className="flex flex-wrap gap-2">
                                <Button className="grow" onClick={() => save({id: target.id, known: [conflict]})}>Replace it with mine</Button>
                                <Button className="grow" onClick={() => save({id: newId(), known: []})}>Save mine as a new plan</Button>
                            </div>
                        </>
                    )}
                    {status !== 'signedIn' && signingIn.message && <ErrorText>{signingIn.message}</ErrorText>}
                </div>
                <fieldset disabled={saving} className="min-w-0">
                    <Fold label="Plan name and description" summary={draft.name} open={planOpen} onToggle={setPlanOpen}>
                        <div className="grid gap-4 px-5 pt-1 pb-5 md:pt-4 @md:grid-cols-2">
                            <TextField
                                label="Plan name"
                                value={draft.name}
                                maxLength={LIMITS.name}
                                error={checked ? planNameProblem(draft.name) : undefined}
                                onChange={(name) => set({name})}
                            />
                            <TextField
                                label="Plan description (optional)"
                                value={draft.description}
                                maxLength={LIMITS.info}
                                multiline
                                onChange={(description) => set({description})}
                            />
                        </div>
                    </Fold>
                    {day ? (
                        // on a phone only the day has its colour, and the page is white
                        <div style={{'--page': color} as CSSProperties}>
                            <DayEditor
                                key={day.id}
                                days={days}
                                index={dayIndex}
                                onChange={setDays}
                                onSelect={(id) => openDay(days.find((other) => other.id === id))}
                                addDay={addDayButton}
                                unfolded={day.id === unfoldedDayId}
                                onUnfold={(open) => setUnfoldedDayId(open ? day.id : null)}
                                openMovementId={movement?.id ?? null}
                                onMovements={setMovements}
                                onOpenMovement={openMovement}
                                checked={checked}
                                editor={sideBySide ? undefined : editor}
                            />
                        </div>
                    ) : (
                        <div className="flex flex-col items-start gap-4 border-t-2 border-ink px-5 py-5">
                            <p>This plan has no days yet</p>
                            {addDayButton}
                        </div>
                    )}
                </fieldset>
            </div>
            {sideBySide && (
                <fieldset
                    disabled={saving}
                    className={classNames('sticky top-3 my-3 me-3 min-w-0 self-start overflow-y-auto rounded-2xl border-2 border-ink bg-white', layout === 'desktop' ? 'h-[calc(100dvh-24px)]' : 'h-[calc(100dvh-90px)]')}
                >
                    {editor ?? <p className="p-7">No exercises yet</p>}
                </fieldset>
            )}
        </div>
    )
}
