import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import Button from '../components/button.tsx'
import {ErrorText, ErrorWithRetry, HomeLink, Notice, PageTitle, Waiting} from '../components/notices.tsx'
import {errorMessage, ServiceError} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import {useAttempt} from '../firebase/useAttempt.ts'
import {usePerUser} from '../firebase/usePerUser.ts'
import {useSignIn} from '../firebase/useSignIn.ts'
import {rememberPlan} from '../lib/last_plan.ts'
import {copyContent, newId} from '../lib/plan.ts'
import {useLoad} from '../lib/useLoad.ts'
import {useRoute} from '../lib/useRoute.ts'
import type {PlanContent} from '../types/plan.ts'
import {PlanView} from './PlanPage.tsx'

/** What a share link opens, for anyone */
export default function SharePage({shareId}: { shareId: string }) {
    const {status, visitorStore, retry} = useSession()
    const load = useLoad(useMemo(
        () => visitorStore && (() => visitorStore.getShare(shareId)),
        [visitorStore, shareId],
    ))

    if (load.state === 'done' && load.value) return <SharedPlan shareId={shareId} content={load.value}/>
    return (
        <>
            <PageTitle>Shared plan</PageTitle>
            {load.state === 'done' ? <Notice><p>This plan is no longer shared</p><HomeLink/></Notice>
                : load.state === 'failed' ? <Failure error={load.error} onRetry={load.retry}/>
                : !visitorStore && status === 'unavailable'
                ? <Failure error={new ServiceError('unreachable')} onRetry={retry}/>
                : <Waiting>Loading…</Waiting>}
        </>
    )
}

function Failure({error, onRetry}: { error: unknown, onRetry: () => void }) {
    const message = errorMessage(error)
    // trying again does not repair a malformed plan
    return error instanceof ServiceError && error.kind === 'invalid'
        ? <Notice><ErrorText>{message}</ErrorText><HomeLink/></Notice>
        : <ErrorWithRetry message={message} onRetry={onRetry}/>
}

function SharedPlan({shareId, content}: { shareId: string, content: PlanContent }) {
    return (
        <>
            <PageTitle>{content.name.trim() || 'Shared plan'}</PageTitle>
            <p dir="auto" className="px-5 pt-2 break-words empty:hidden">{content.description}</p>
            <PlanView content={content} place={`s/${shareId}`} dayHeading="h2"/>
            <SaveBar content={content}/>
        </>
    )
}

/** Saves an independent copy, signing in first if needed. Stays above the footer while scrolling. */
function SaveBar({content}: { content: PlanContent }) {
    const {status, store} = useSession()
    const {go} = useRoute()
    const {busy, message, run} = useAttempt()
    // made once per person, so that a retry after a timeout saves the same plan and not a second one
    const copy = usePerUser(() => ({id: newId(), content: copyContent(content), saved: false}))
    // They signed in to save. It has to wait for the store of the new session.
    const [pending, setPending] = useState(false)
    const label = 'Save to my plans'
    const signingIn = useSignIn({label, onSignedIn: () => setPending(true)})

    // `busy` is a render late when a second tap and the end of signing in come together
    const saving = useRef(false)
    const save = useCallback(() => {
        if (!store || saving.current) return
        saving.current = true
        void run(async () => {
            try {
                // a tap may still come before the copy has opened; it then only opens it
                if (!copy.saved) await store.save(copy.id, copy.content)
                copy.saved = true
            } finally {
                saving.current = false
            }
        }, () => {
            rememberPlan(copy.id)
            go({page: 'plan', id: copy.id}, {replace: true})
        })
    }, [store, run, copy, go])

    useEffect(() => {
        if (!pending || status !== 'signedIn') return
        setPending(false)
        save()
    }, [pending, status, save])

    const button = status === 'signedIn'
        ? {label: busy ? 'Saving…' : label, onClick: busy ? undefined : save, message}
        : signingIn
    return (
        <div className="page-bg sticky bottom-16.5 z-9 flex flex-col gap-2 border-t-2 border-ink px-5 py-2.5 min-[1200px]:bottom-0">
            {button.message && <ErrorText>{button.message}</ErrorText>}
            <Button primary className="min-h-12 w-full" disabled={!button.onClick} onClick={button.onClick}>{button.label}</Button>
        </div>
    )
}
