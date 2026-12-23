import {useMemo, useRef, useState} from 'react'
import Button from '../components/button.tsx'
import ConfirmDialog from '../components/confirm_dialog.tsx'
import {ErrorText, ErrorWithRetry, Notice, PageTitle, SignInNotice, Waiting} from '../components/notices.tsx'
import {errorMessage} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import type {PlanStore} from '../firebase/store.ts'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useCopyStarter} from '../firebase/useCopyStarter.ts'
import {toHash} from '../lib/route.ts'
import {useLoad} from '../lib/useLoad.ts'
import {useRoute} from '../lib/useRoute.ts'
import type {Plan} from '../types/plan.ts'

export default function MyPlansPage() {
    const {status, store} = useSession()
    if (status === 'signedIn' && store) return <MyPlans store={store}/>
    return (
        <>
            <PageTitle>My plans</PageTitle>
            <SignInNotice needed><p>Sign in to make plans of your own.</p></SignInNotice>
        </>
    )
}

function MyPlans({store}: { store: PlanStore }) {
    const {go} = useRoute()
    const {copyStarter, busy: copying, message: copyMessage} = useCopyStarter()
    const heading = useRef<HTMLHeadingElement>(null)

    return (
        <div className="px-2">
            <PageTitle ref={heading}>My plans</PageTitle>
            <div className="flex flex-wrap justify-center gap-2 py-4">
                <Button primary onClick={() => go({page: 'edit', id: 'new'})}>New plan</Button>
                <Button disabled={copying} onClick={copyStarter}>Copy the starter plan</Button>
            </div>
            {copyMessage && <Notice><ErrorText>{copyMessage}</ErrorText></Notice>}
            <PlanList store={store} onDeleted={() => heading.current?.focus()}/>
        </div>
    )
}

function PlanList({store, onDeleted}: { store: PlanStore, onDeleted: () => void }) {
    const load = useLoad(useMemo(() => () => store.list(), [store]))
    const {busy: deleting, message, run} = useAttempt()
    const [deletedIds, setDeletedIds] = useState<string[]>([])
    const [asking, setAsking] = useState<Plan>()

    if (load.state === 'loading') return <Waiting>Loading…</Waiting>
    if (load.state === 'failed') return <ErrorWithRetry message={errorMessage(load.error)} onRetry={load.retry}/>

    const plans = load.value.filter(({id}) => !deletedIds.includes(id))

    const remove = (plan: Plan) => {
        setAsking(undefined)
        void run(() => store.remove(plan), () => {
            setDeletedIds((ids) => [...ids, plan.id])
            onDeleted() // the button that had the focus is gone
        })
    }

    return (
        <>
            {message && <Notice><ErrorText>{message}</ErrorText></Notice>}
            {plans.length === 0 && <Notice><p>No plans yet</p></Notice>}
            <ul>
                {plans.map((plan) => (
                    <li key={plan.id} className="mb-3 flex items-center rounded-xl border border-slate-100 bg-white p-2 shadow-sm shadow-slate-200">
                        <a href={toHash({page: 'plan', id: plan.id})} className="min-w-0 grow p-2 break-words">
                            <span dir="auto" className="block text-lg text-gray-900">{plan.name}</span>
                            <span dir="auto" className="block text-sm text-gray-600 empty:hidden">{plan.description}</span>
                            <span className="text-xs text-pink-700">
                                {plan.days.length} {plan.days.length === 1 ? 'day' : 'days'}
                            </span>
                        </a>
                        <Button
                            aria-label={`Delete ${plan.name}`}
                            disabled={deleting}
                            className="shrink-0"
                            onClick={() => setAsking(plan)}
                        >
                            Delete
                        </Button>
                    </li>
                ))}
            </ul>
            {asking && (
                <ConfirmDialog
                    title="Delete this plan?"
                    message="Its share link will stop working too."
                    confirmLabel="Delete"
                    onConfirm={() => remove(asking)}
                    onCancel={() => setAsking(undefined)}
                />
            )}
        </>
    )
}
