import {useRef, useState} from 'react'
import Button from '../components/button.tsx'
import ConfirmDialog from '../components/confirm_dialog.tsx'
import Icon, {type IconName} from '../components/icon.tsx'
import {ErrorText, ErrorWithRetry, Notice, PageTitle, SignInNotice, Waiting} from '../components/notices.tsx'
import PlanCover from '../components/plan_cover.tsx'
import {errorMessage, ServiceError} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useCopyPlan} from '../firebase/useCopyPlan.ts'
import {usePlans} from '../firebase/usePlan.ts'
import {copyName} from '../lib/plan.ts'
import {useRoute} from '../lib/useRoute.ts'
import type {Plan} from '../types/plan.ts'

export default function MyPlansPage() {
    const {status, store, retry} = useSession()
    const {go} = useRoute()
    const {load, error, refreshing, refresh} = usePlans()
    const copying = useCopyPlan()
    const deleting = useAttempt()
    const [asking, setAsking] = useState<Plan>()
    const heading = useRef<HTMLHeadingElement>(null)

    // without a connection, the plans kept on this device can still be opened
    if (status !== 'signedIn' && load.state !== 'done') {
        return (
            <>
                <PageTitle>My plans</PageTitle>
                <SignInNotice needed><p>Sign in to make plans of your own.</p></SignInNotice>
            </>
        )
    }

    const plans = load.state === 'done' ? load.value : []
    const busy = !store || copying.busy || deleting.busy
    const message = copying.message ?? deleting.message

    const remove = (plan: Plan) => {
        setAsking(undefined)
        // the button that had the focus is then gone
        void deleting.run(async () => store?.remove(plan), () => heading.current?.focus())
    }

    const duplicate = ({id}: Plan) => copying.copyPlan(async (store) => {
        const plan = await store.get(id) // the one here may be old
        if (!plan) throw new ServiceError('unknown', 'the plan was deleted')
        return {...plan, name: copyName(plan.name, plans.map(({name}) => name))}
    })

    return (
        <>
            <PageTitle ref={heading}>My plans</PageTitle>
            <div className="flex flex-wrap gap-2 px-5 py-4">
                <Button primary disabled={!store} onClick={() => go({page: 'edit', id: 'new'})}><Icon name="plus" className="h-5 w-5"/>New plan</Button>
                <Button disabled={busy} onClick={copying.copyStarter}>Copy the starter plan</Button>
                {load.state === 'done' && status === 'signedIn' && (
                    <Button disabled={refreshing} onClick={refresh}>{refreshing ? 'Refreshing…' : 'Refresh'}</Button>
                )}
            </div>
            {message && <Notice><ErrorText>{message}</ErrorText></Notice>}
            {status === 'unavailable'
                ? <ErrorWithRetry message={errorMessage(new ServiceError('unreachable'))} onRetry={retry}/>
                : error !== undefined && <ErrorWithRetry message={errorMessage(error)} onRetry={refresh}/>}
            {load.state === 'loading' && <Waiting>Loading…</Waiting>}
            {load.state === 'done' && plans.length === 0 && <Notice><p>No plans yet</p></Notice>}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] gap-4 px-5 pb-6">
                {plans.map((plan) => (
                    <PlanCover
                        key={plan.id}
                        plan={plan}
                        action={
                            <>
                                <CoverButton label={`Duplicate ${plan.name}`} icon="copy" disabled={busy} onClick={() => duplicate(plan)}/>
                                <CoverButton label={`Delete ${plan.name}`} icon="trash" disabled={busy} onClick={() => setAsking(plan)}/>
                            </>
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

const CoverButton = ({label, icon, disabled, onClick}: { label: string, icon: IconName, disabled: boolean, onClick: () => void }) => (
    <button
        type="button"
        aria-label={label}
        disabled={disabled}
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-ink bg-white hover:bg-ink hover:text-white disabled:opacity-50"
        onClick={onClick}
    >
        <Icon name={icon} className="h-5 w-5"/>
    </button>
)
