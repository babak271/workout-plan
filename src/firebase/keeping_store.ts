import {dropPlan, doubtPlan, keepList, keepPlan, keptPlans} from '../lib/kept_plans'
import type {PlanStore} from './store'

/**
 * The same store, which also keeps on this device what it reads and writes for `uid`.
 * It always asks the service: whether that is needed is up to usePlan and usePlans.
 */
export function keepingStore(store: PlanStore, uid: string): PlanStore {
    // goes up when a write starts and when it ends
    let writes = 0

    /** An answer that was on its way during a write may be from before it, and is not kept. */
    async function read<T>(ask: () => Promise<T>, keep: (answer: T) => void): Promise<T> {
        const before = writes
        const answer = await ask()
        if (writes === before) keep(answer)
        return answer
    }

    /** A write that failed may have gone through all the same. */
    async function write<T>(planId: string, ask: () => Promise<T>, keep: (answer: T) => void): Promise<T> {
        writes++
        try {
            const answer = await ask()
            keep(answer)
            return answer
        } catch (error) {
            doubtPlan(uid, planId)
            throw error
        } finally {
            writes++
        }
    }

    const keepShareId = (planId: string, shareId: string | null) => {
        const plan = keptPlans()?.plans.find(({id}) => id === planId)
        if (plan) keepPlan(uid, {...plan, shareId}, true)
        doubtPlan(uid, planId) // what was shared is the stored plan, which may be newer than the one here
    }

    return {
        list: () => read(() => store.list(), (plans) => keepList(uid, plans)),
        get: (id) => read(() => store.get(id), (plan) => plan ? keepPlan(uid, plan, false) : dropPlan(uid, id)),
        save: (id, content, known) => write(id, () => store.save(id, content, known), (found) => {
            if (found !== null) return doubtPlan(uid, id) // something else is stored
            const shareId = keptPlans()?.plans.find((plan) => plan.id === id)?.shareId ?? null
            const {name, description, days} = content
            keepPlan(uid, {id, name, description, days, shareId}, true)
        }),
        remove: (plan) => write(plan.id, () => store.remove(plan), () => dropPlan(uid, plan.id)),
        share: (plan) => write(plan.id, () => store.share(plan), (shareId) => keepShareId(plan.id, shareId)),
        unshare: (plan) => write(plan.id, () => store.unshare(plan), () => keepShareId(plan.id, null)),
        getShare: (shareId) => store.getShare(shareId),
    }
}
