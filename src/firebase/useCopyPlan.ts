import {useCallback} from 'react'
import {rememberPlan} from '../lib/last_plan'
import {copyContent, fingerprint, newId} from '../lib/plan'
import {useRoute} from '../lib/useRoute'
import {starter} from '../starter'
import type {PlanContent} from '../types/plan'
import {useSession} from './session'
import type {PlanStore} from './store'
import {useAttempt} from './useAttempt'
import {usePerUser} from './usePerUser'

/** Saves a copy of a plan, then opens it in the editor. */
export function useCopyPlan({replace = false} = {}) {
    const {store} = useSession()
    const {go} = useRoute()
    const {busy, message, run} = useAttempt()
    // Copies that are not known to be saved, by what they are copies of. They are made once per person,
    // so that a retry after a timeout saves the same plan and not a second one.
    const copies = usePerUser(() => new Map<string, { id: string, content: PlanContent }>())

    const copyPlan = useCallback((getContent: (store: PlanStore) => PlanContent | Promise<PlanContent>) => {
        if (!store) return
        let id = ''
        void run(async () => {
            const content = await getContent(store)
            const key = fingerprint(content)
            const copy = copies.get(key) ?? {id: newId(), content: copyContent(content)}
            copies.set(key, copy)
            await store.save(copy.id, copy.content)
            copies.delete(key)
            id = copy.id
            rememberPlan(id)
        }, () => go({page: 'edit', id}, {replace}))
    }, [store, go, run, copies, replace])

    const copyStarter = useCallback(() => copyPlan(() => starter), [copyPlan])

    return {copyPlan, copyStarter, busy, message}
}
