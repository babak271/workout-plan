import {useEffect, useState} from 'react'
import DayButtons from '../components/day_buttons.tsx'
import ListItems from '../components/list_items.tsx'
import {ErrorWithRetry, PlanNotice, SignInNotice, Waiting} from '../components/notices.tsx'
import Title from '../components/title.tsx'
import {errorMessage} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import {usePlan} from '../firebase/usePlan.ts'
import {lastPlanId} from '../lib/last_plan.ts'
import {useRoute} from '../lib/useRoute.ts'
import {starter} from '../starter.ts'
import type {PlanContent} from '../types/plan.ts'

/** A stored plan */
export function PlanPage({id}: { id: string }) {
    const load = usePlan(id)
    return load.state === 'done' && load.value
        ? <PlanView content={load.value}/>
        : <PlanNotice title="Plan" load={load}/>
}

/**
 * The plan last opened on this device. Until that is there, or if it cannot be had, the starter,
 * which waits for nothing. `onShow` tells which one it is.
 */
export function HomePage({onShow}: { onShow: (planId: string) => void }) {
    const {status} = useSession()
    const {go} = useRoute()
    const [lastId] = useState(lastPlanId)
    const load = usePlan(lastId)
    const plan = load.state === 'done' ? load.value : null
    const shownId = plan?.id ?? 'starter'

    useEffect(() => onShow(shownId), [onShow, shownId])

    if (plan) return <PlanView content={plan}/>
    return (
        <>
            {lastId !== null && (status === 'loading' || (status === 'signedIn' && load.state === 'loading')) ? (
                <Waiting>Opening your last plan…</Waiting>
            ) : status !== 'signedIn' ? (
                <SignInNotice
                    label="Sign in to make your own"
                    needed={lastId !== null}
                    onSignedIn={() => go({page: 'plans'})}
                />
            ) : load.state === 'failed' && (
                <ErrorWithRetry message={errorMessage(load.error)} onRetry={load.retry}/>
            )}
            <PlanView content={starter}/>
        </>
    )
}

/** A plan to follow, one day at a time */
export function PlanView({content}: { content: PlanContent }) {
    const [dayId, setDayId] = useState<string>()
    // the first day, also when the chosen one is gone
    const day = content.days.find((d) => d.id === dayId) ?? content.days[0]

    return (
        <div className="bg-slate-50">
            {day ? (
                <>
                    <Title name={day.name} info={day.info} dayCount={content.days.length}/>
                    <DayButtons days={content.days} currentDayId={day.id} onSelect={setDayId}/>
                    <ListItems movements={day.movements}/>
                </>
            ) : (
                <p className="py-8 text-center text-sm text-gray-600">This plan has no days yet</p>
            )}
        </div>
    )
}
