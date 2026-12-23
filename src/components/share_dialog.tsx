import {useEffect, useId, useMemo, useRef, useState} from 'react'
import {errorCode, errorMessage, ServiceError} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import type {PlanStore} from '../firebase/store.ts'
import {useAttempt} from '../firebase/useAttempt.ts'
import {toHash} from '../lib/route.ts'
import {useLoad} from '../lib/useLoad.ts'
import type {Plan} from '../types/plan.ts'
import Button from './button.tsx'
import Dialog from './dialog.tsx'
import {ErrorText, ErrorWithRetry, PlanNotFound, Waiting} from './notices.tsx'

/** Shares the plan with this ID as it is stored now, or stops sharing it. */
export default function ShareDialog({planId, onClose}: { planId: string, onClose: () => void }) {
    const {store} = useSession()
    const load = useLoad(useMemo(() => store && (() => store.get(planId)), [store, planId]))
    // until it is known whether the link is off, the dialog stays, or a failure would go unseen
    const [stopping, setStopping] = useState(false)
    return (
        <Dialog title="Share this plan" onClose={() => { if (!stopping) onClose() }}>
            {load.state === 'loading' ? <Waiting>Loading…</Waiting>
                : load.state === 'failed' ? <ErrorWithRetry message={errorMessage(load.error)} onRetry={load.retry}/>
                : load.value && store ? <Sharing plan={load.value} store={store} stopping={stopping} setStopping={setStopping}/>
                : <PlanNotFound/>}
        </Dialog>
    )
}

const shareLink = (shareId: string) =>
    location.origin + import.meta.env.BASE_URL + toHash({page: 'share', shareId})

const timedOut = (error: unknown) => error instanceof ServiceError && error.kind === 'unreachable'

/** Firestore answered, and changed nothing. */
const refused = (error: unknown) =>
    error instanceof ServiceError && (error.kind === 'quota' || errorCode(error.cause) === 'permission-denied')

/** The sheet was closed, or is already open. */
const NOT_ERRORS = ['AbortError', 'InvalidStateError']

interface SharingProps {
    plan: Plan
    store: PlanStore
    stopping: boolean
    setStopping: (stopping: boolean) => void
}

function Sharing({plan, store, stopping, setStopping}: SharingProps) {
    const {busy, message, run} = useAttempt()
    const [shareId, setShareId] = useState(plan.shareId)
    // a request failed, and may have gone through all the same
    const [uncertain, setUncertain] = useState(false)
    const [notice, setNotice] = useState('')
    const content = useRef<HTMLDivElement>(null)
    const linkField = useRef<HTMLInputElement>(null)
    const fieldId = useId()

    // the button that had the focus was disabled meanwhile, and may be gone
    useEffect(() => {
        if (busy || document.activeElement !== document.body) return
        content.current?.querySelector<HTMLElement>('input, button:enabled')?.focus()
    }, [busy])

    const share = () => {
        setNotice('')
        void run(async () => {
            try {
                const newShareId = await store.share({...plan, shareId})
                setShareId(newShareId)
                setUncertain(false)
                if (!shareId) return
                // or by an attempt to stop here that timed out
                const stoppedBy = uncertain ? 'The link no longer works.' : 'Sharing was stopped on another device.'
                setNotice(newShareId === null ? stoppedBy
                    : newShareId === shareId ? 'The shared version is up to date.'
                    : 'The link was replaced on another device. This is the new one, and it is up to date.')
            } catch (error) {
                if (timedOut(error)) setUncertain(true)
                throw error
            }
        })
    }

    const stop = () => {
        setNotice('Stopping…')
        setStopping(true)
        void run(async () => {
            try {
                await store.unshare(plan)
                setShareId(null)
                setUncertain(false)
                setNotice('The link no longer works.')
            } catch (error) {
                const unsure = uncertain || !refused(error)
                setUncertain(unsure)
                setNotice(unsure ? 'The link may still work.' : 'The link still works.')
                throw error
            } finally {
                setStopping(false)
            }
        })
    }

    const copy = async (link: string) => {
        try {
            await navigator.clipboard.writeText(link)
            setNotice('Link copied')
        } catch {
            linkField.current?.focus()
            linkField.current?.select()
            setNotice('Copying didn\'t work. Copy the selected link yourself.')
        }
    }

    const send = async (link: string) => {
        setNotice('')
        try {
            await navigator.share({title: plan.name, url: link})
        } catch (error) {
            if (NOT_ERRORS.includes((error as Error).name)) return
            setNotice('Sending didn\'t work. Copy the link instead.')
        }
    }

    const link = shareId && shareLink(shareId)
    const canSend = 'share' in navigator
    return (
        <div ref={content} className="flex flex-col gap-3">
            <p dir="auto" className="text-base text-gray-900">{plan.name}</p>
            <p className="text-sm text-gray-800">
                {link
                    ? 'People with the link see the plan as it was when you last shared it. To share later edits, tap Update shared version.'
                    : 'People with the link will see the plan as it is now. Later edits aren\'t shared until you update the link.'}
            </p>
            {link && (
                <>
                    <div>
                        <label htmlFor={fieldId} className="block pb-1 text-sm text-gray-600">Link</label>
                        <input
                            ref={linkField}
                            id={fieldId}
                            type="text"
                            dir="ltr"
                            readOnly
                            value={link}
                            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-gray-900"
                            onFocus={(event) => event.target.select()}
                        />
                    </div>
                    <div className="flex gap-2">
                        {canSend && <Button primary disabled={stopping} className="grow" onClick={() => send(link)}>Send</Button>}
                        <Button primary={!canSend} disabled={stopping} className="grow" onClick={() => copy(link)}>Copy</Button>
                    </div>
                </>
            )}
            {message && <ErrorText>{message}</ErrorText>}
            <div>
                {/* always there, or screen readers miss what appears in it; in here it leaves no gap while empty */}
                <p role="status" className="text-sm text-gray-800 not-empty:pb-3">{notice}</p>
                <div className="flex flex-wrap gap-2">
                    {/* the key makes it another button, so that the focus goes to the new link */}
                    <Button key={link ? 'update' : 'create'} primary={!link} disabled={busy} className="grow" onClick={share}>
                        {link ? 'Update shared version' : message ? 'Try again' : 'Create link'}
                    </Button>
                    {(link || uncertain) && <Button disabled={busy} className="grow" onClick={stop}>Stop sharing</Button>}
                </div>
            </div>
        </div>
    )
}
