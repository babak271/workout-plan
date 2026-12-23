import {useMemo} from 'react'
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

/** Opens a plan once someone is signed in, and remembers it as the last one. Without an ID it keeps waiting. */
export function usePlan(id: string | null): Load<Plan | null> {
    const {status, store} = useSession()
    const load = useMemo(
        () => status === 'signedIn' && store && id !== null ? () => openPlan(store, id) : null,
        [status, store, id],
    )
    return useLoad(load)
}
