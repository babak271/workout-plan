// Stands in for firebase/session.tsx: vi.mock('../firebase/session', () => import('../test/session'))
import {act} from '@testing-library/react'
import {type ReactNode, useSyncExternalStore} from 'react'
import {vi} from 'vitest'
import {ServiceError} from '../firebase/errors'
import {keepingStore} from '../firebase/keeping_store'
import type {useSession as realUseSession} from '../firebase/session'
import type {PlanStore} from '../firebase/store'
import {keepPlansOf} from '../lib/kept_plans'
import {fingerprint} from '../lib/plan'
import type {Plan, PlanContent} from '../types/plan'

type Session = ReturnType<typeof realUseSession>

let session: Session
const listeners = new Set<() => void>()

function set(status: Session['status'], store: PlanStore | null, uid: string | null) {
    // as in auth.ts, which does nothing until it is known who is signed in
    if (status === 'signedIn' || status === 'signedOut') keepPlansOf(uid)
    session = {...session, status, store: store && uid !== null ? keepingStore(store, uid) : store, uid}
    listeners.forEach((notify) => notify())
}

export const useSession = () => useSyncExternalStore(
    (notify) => {
        listeners.add(notify)
        return () => { listeners.delete(notify) }
    },
    () => session,
)

export const SessionProvider = ({children}: { children: ReactNode }) => children

/** Plans and shares in memory. As in Firestore, the plans of someone else are refused. */
export function memoryStore(plans: Plan[] = [], othersIds: string[] = []) {
    const saved = new Map(plans.map((plan) => [plan.id, plan]))
    const shares = new Map<string, PlanContent>()
    let links = 0
    return {
        saved,
        shares,
        list: vi.fn(async () => [...saved.values()]),
        get: vi.fn(async (id: string) => {
            if (othersIds.includes(id)) throw new ServiceError('unknown', {code: 'permission-denied'})
            return saved.get(id) ?? null
        }),
        save: vi.fn(async (id: string, content: PlanContent, known?: string[]): Promise<string | null> => {
            const stored = saved.has(id) ? fingerprint(saved.get(id)) : null
            if (known && stored !== null && ![...known, fingerprint(content)].includes(stored)) return stored
            saved.set(id, {shareId: null, ...saved.get(id), ...content, id})
            return null
        }),
        remove: vi.fn(async (plan: Plan) => { saved.delete(plan.id) }),
        share: vi.fn(async (plan: Plan) => {
            if (plan.shareId && !saved.get(plan.id)?.shareId) return null // stopped elsewhere
            const shareId = saved.get(plan.id)?.shareId ?? `link-${++links}`
            saved.set(plan.id, {...saved.get(plan.id)!, shareId})
            shares.set(shareId, saved.get(plan.id)!)
            return shareId
        }),
        unshare: vi.fn(async (plan: Plan) => {
            shares.delete(saved.get(plan.id)?.shareId ?? '')
            saved.set(plan.id, {...saved.get(plan.id)!, shareId: null})
        }),
        getShare: vi.fn(async (shareId: string) => shares.get(shareId) ?? null),
    } satisfies PlanStore & { saved: unknown, shares: unknown }
}

const visitorStore = (): PlanStore => {
    const refuse = async () => { throw new ServiceError('unknown', 'signed out') }
    return {...memoryStore(), list: refuse, get: refuse, save: refuse, remove: refuse}
}

export const signIn = vi.fn<Session['signIn']>()
export const signOut = vi.fn<Session['signOut']>()
export const retry = vi.fn<Session['retry']>()

/** Sets who is signed in, before or after rendering. */
export function setSession(status: Session['status'], store?: PlanStore, uid = 'alice') {
    const next = {signedIn: store ?? memoryStore(), signedOut: visitorStore(), loading: null, unavailable: null}[status]
    act(() => set(status, next, status === 'signedIn' ? uid : null))
}

/** Firebase has loaded, so that shared plans can be opened, whatever the status. */
export function setVisitorStore(visitorStore: Session['visitorStore']) {
    act(() => {
        session = {...session, visitorStore}
        listeners.forEach((notify) => notify())
    })
}

/** Signing in works, and gives this store. As in the app, that happens before signIn() resolves. */
export function signInGives(store: PlanStore, uid = 'alice') {
    signIn.mockImplementation(async () => {
        set('signedIn', store, uid)
        return true
    })
}

export function resetSession() {
    keepPlansOf(null)
    signIn.mockReset().mockResolvedValue(false)
    signOut.mockReset().mockResolvedValue(undefined)
    retry.mockReset()
    session = {status: 'loading', store: null, visitorStore: null, uid: null, signIn, signOut, retry}
}
resetSession()
