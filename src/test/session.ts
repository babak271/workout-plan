// Stands in for firebase/session.tsx: vi.mock('../firebase/session', () => import('../test/session'))
import {act} from '@testing-library/react'
import {type ReactNode, useSyncExternalStore} from 'react'
import {vi} from 'vitest'
import {ServiceError} from '../firebase/errors'
import type {useSession as realUseSession} from '../firebase/session'
import type {PlanStore} from '../firebase/store'
import type {Plan, PlanContent} from '../types/plan'

type Session = ReturnType<typeof realUseSession>

let session: Session
const listeners = new Set<() => void>()

function set(status: Session['status'], store: PlanStore | null, uid: string | null) {
    session = {...session, status, store, uid}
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

/** Plans in memory. As in Firestore, the plans of someone else are refused. */
export function memoryStore(plans: Plan[] = [], othersIds: string[] = []) {
    const saved = new Map(plans.map((plan) => [plan.id, plan]))
    return {
        saved,
        list: vi.fn(async () => [...saved.values()]),
        get: vi.fn(async (id: string) => {
            if (othersIds.includes(id)) throw new ServiceError('unknown', {code: 'permission-denied'})
            return saved.get(id) ?? null
        }),
        save: vi.fn(async (id: string, content: PlanContent) => {
            saved.set(id, {shareId: null, ...saved.get(id), ...content, id})
        }),
        remove: vi.fn(async (plan: Plan) => { saved.delete(plan.id) }),
        share: vi.fn(),
        unshare: vi.fn(),
        getShare: vi.fn(),
    } satisfies PlanStore & { saved: unknown }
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

/** Signing in works, and gives this store. As in the app, that happens before signIn() resolves. */
export function signInGives(store: PlanStore, uid = 'alice') {
    signIn.mockImplementation(async () => {
        set('signedIn', store, uid)
        return true
    })
}

export function resetSession() {
    signIn.mockReset().mockResolvedValue(false)
    signOut.mockReset().mockResolvedValue(undefined)
    retry.mockReset()
    session = {status: 'loading', store: null, uid: null, signIn, signOut, retry}
}
resetSession()
