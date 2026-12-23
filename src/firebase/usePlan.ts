import {useCallback, useEffect, useMemo, useState} from 'react'
import {isListFresh, isPlanFresh, useKeptPlans} from '../lib/kept_plans'
import {rememberPlan} from '../lib/last_plan'
import {type Load, useLoad} from '../lib/useLoad'
import type {Plan} from '../types/plan'
import {errorCode, ServiceError} from './errors'
import {useSession} from './session'
import type {PlanStore} from './store'

/** null if there is no such plan, or it is someone else's */
async function openPlan(store: PlanStore, id: string): Promise<Plan | null> {
    try {
        const plan = await store.get(id)
        if (plan) rememberPlan(id)
        return plan
    } catch (error) {
        if (error instanceof ServiceError && errorCode(error.cause) === 'permission-denied') return null
        throw error
    }
}

/** What is kept on this device, also while it is not known who is signed in, but not once that is nobody. */
function useOwnKeptPlans() {
    const {status, uid} = useSession()
    const kept = useKeptPlans()
    if (status === 'signedOut' || (status === 'signedIn' && kept?.ownerUid !== uid)) return null
    return kept
}

/**
 * Opens a plan, and remembers it as the last one. One kept on this device is there at once, and is
 * read again only if that was long ago; if that fails, the kept one will do.
 * Without an ID it keeps waiting. `latest` is for changing the plan: it always reads, once someone is signed in.
 */
export function usePlan(id: string | null, {latest = false} = {}): Load<Plan | null> {
    const {status, store} = useSession()
    const keptPlan = useOwnKeptPlans()?.plans.find((plan) => plan.id === id)
    const plan = latest ? undefined : keptPlan

    const ask = useMemo(
        () => status === 'signedIn' && store && id !== null ? () => openPlan(store, id) : null,
        [status, store, id],
    )
    // decided once, so that the answer does not take back the question
    const old = useMemo(() => ask !== null && id !== null && !isPlanFresh(id), [ask, id])
    const load = useLoad(old || !plan ? ask : null)

    const openedId = plan?.id
    useEffect(() => { if (openedId) rememberPlan(openedId) }, [openedId])

    return plan ? {state: 'done', value: plan, retry: load.retry} : load
}

interface Plans {
    load: Load<Plan[]>
    /** why the plans in `load` could not be read again */
    error?: unknown
    refreshing: boolean
    /** Reads them again, however new they are. */
    refresh: () => void
}

/** All plans of the person: those kept on this device at once, and read again if that was long ago */
export function usePlans(): Plans {
    const {status, store} = useSession()
    const kept = useOwnKeptPlans()
    const plans = kept && kept.listed !== null ? kept.plans : null

    const ask = useMemo(() => status === 'signedIn' && store ? () => store.list() : null, [status, store])
    const old = useMemo(() => ask !== null && !isListFresh(), [ask])
    const [forced, setForced] = useState(false)
    const asking = old || forced || !plans ? ask : null
    const load = useLoad(asking)

    const {retry} = load
    const refresh = useCallback(() => {
        setForced(true)
        retry()
    }, [retry])

    return {
        load: plans ? {state: 'done', value: plans, retry} : load,
        error: load.state === 'failed' ? load.error : undefined,
        refreshing: asking !== null && load.state === 'loading',
        refresh,
    }
}
