import {useMemo, useRef, useState} from 'react'
import Button from '../components/button.tsx'
import ConfirmDialog from '../components/confirm_dialog.tsx'
import Icon from '../components/icon.tsx'
import {ErrorText, ErrorWithRetry, Notice, PageTitle, SignInNotice, Waiting} from '../components/notices.tsx'
import PlanCover from '../components/plan_cover.tsx'
import {errorMessage} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import type {PlanStore} from '../firebase/store.ts'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useCopyStarter} from '../firebase/useCopyStarter.ts'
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
        <>
            <PageTitle ref={heading}>My plans</PageTitle>
            <div className="flex flex-wrap gap-2 px-5 py-4">
                <Button primary onClick={() => go({page: 'edit', id: 'new'})}><Icon name="plus" className="h-5 w-5"/>New plan</Button>
                <Button disabled={copying} onClick={copyStarter}>Copy the starter plan</Button>
            </div>
            {copyMessage && <Notice><ErrorText>{copyMessage}</ErrorText></Notice>}
            <PlanList store={store} onDeleted={() => heading.current?.focus()}/>
        </>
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
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] gap-4 px-5 pb-6">
                {plans.map((plan) => (
                    <PlanCover
                        key={plan.id}
                        plan={plan}
                        action={
                            <button
                                type="button"
                                aria-label={`Delete ${plan.name}`}
                                disabled={deleting}
                                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-ink bg-white hover:bg-ink hover:text-white disabled:opacity-50"
                                onClick={() => setAsking(plan)}
                            >
                                <Icon name="trash" className="h-5 w-5"/>
                            </button>
                        }
                    />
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
