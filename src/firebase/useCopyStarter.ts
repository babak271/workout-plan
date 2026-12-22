import {useCallback} from 'react'
import {rememberPlan} from '../lib/last_plan'
import {copyContent, newId} from '../lib/plan'
import {useRoute} from '../lib/useRoute'
import {starter} from '../starter'
import {useSession} from './session'
import {useAttempt} from './useAttempt'
import {usePerUser} from './usePerUser'

/** Saves a copy of the starter plan, then opens it in the editor. */
export function useCopyStarter({replace = false} = {}) {
    const {store} = useSession()
    const {go} = useRoute()
    const {busy, message, run} = useAttempt()
    // made once per person, so that a retry after a timeout saves the same plan and not a second one
    const copy = usePerUser(() => ({id: newId(), content: copyContent(starter)}))

    const copyStarter = useCallback(() => {
        if (!store) return
        void run(async () => {
            await store.save(copy.id, copy.content)
            rememberPlan(copy.id)
        }, () => go({page: 'edit', id: copy.id}, {replace}))
    }, [store, go, run, copy, replace])

    return {copyStarter, busy, message}
}
