import {useCallback, useEffect, useRef, useState} from 'react'
import {useSession} from '../firebase/session.tsx'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useSignIn} from '../firebase/useSignIn.ts'
import {dayHasProblems, finishDraft, newDay, planNameProblem} from '../lib/draft.ts'
import {rememberPlan} from '../lib/last_plan.ts'
import {fingerprint, LIMITS, newId} from '../lib/plan.ts'
import {forgetDraft, keepDraft, type StoredDraft} from '../lib/stored_draft.ts'
import {useRoute, useUnsavedGuard} from '../lib/useRoute.ts'
import type {PlanContent} from '../types/plan.ts'
import Button from './button.tsx'
import DayEditor from './day_editor.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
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
    const [openDays, setOpenDays] = useState(() => content.days.slice(0, 1).map((day) => day.id))
    // how often Save found a problem; from the first time on, problems are shown
    const [refusals, setRefusals] = useState(0)
    const form = useRef<HTMLFieldSetElement>(null)
    const saveButton = useRef<HTMLButtonElement>(null)

    const dirty = restored || draft !== content
    const someoneElse = uid !== null && uid !== ownerUid
    const canSave = status === 'signedIn' && !someoneElse
    const checked = refusals > 0
    const set = (fields: Partial<PlanContent>) => setDraft({...draft, ...fields})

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
            const wrong = draft.days.filter(dayHasProblems).map((day) => day.id)
            setOpenDays([...openDays, ...wrong])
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
        const day = newDay(draft.days)
        changeThenFocus(() => {
            set({days: [...draft.days, day]})
            setOpenDays([...openDays, day.id])
        }, focusIds.dayName(day.id))
    }

    const toggleDay = (dayId: string) =>
        setOpenDays(openDays.includes(dayId) ? openDays.filter((open) => open !== dayId) : [...openDays, dayId])

    return (
        <div className="px-2">
            <div className="sticky top-0 z-9 -mx-2 mb-3 bg-white px-4 py-2 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                    <h1 className="text-2xl font-medium text-gray-900">{target.id === page ? 'Edit plan' : 'New plan'}</h1>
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
                <p role="status" className="text-sm text-gray-600">
                    {restored && draft === content && 'Your unsaved changes were restored.'}
                </p>
                {message && <ErrorText>{message}</ErrorText>}
                {canSave && conflict !== null && (
                    <>
                        <ErrorText>This plan was changed on another device.</ErrorText>
                        <div className="flex flex-wrap gap-2 pt-2">
                            <Button className="grow" onClick={() => save({id: target.id, known: [conflict]})}>Replace it with mine</Button>
                            <Button className="grow" onClick={() => save({id: newId(), known: []})}>Save mine as a new plan</Button>
                        </div>
                    </>
                )}
                {status !== 'signedIn' && signingIn.message && <ErrorText>{signingIn.message}</ErrorText>}
            </div>
            <fieldset ref={form} disabled={saving} className="flex min-w-0 flex-col gap-3">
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
                {draft.days.length === 0 && (
                    <p className="py-4 text-center text-sm text-gray-600">This plan has no days yet</p>
                )}
                {draft.days.map((day, index) => (
                    <DayEditor
                        key={day.id}
                        days={draft.days}
                        index={index}
                        onChange={(days) => set({days})}
                        open={openDays.includes(day.id)}
                        onToggle={() => toggleDay(day.id)}
                        checked={checked}
                    />
                ))}
                <Button id={focusIds.addDay} disabled={draft.days.length >= LIMITS.days} onClick={addDay}>Add day</Button>
            </fieldset>
        </div>
    )
}
