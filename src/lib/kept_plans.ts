// The plans of the person who is signed in, kept on this device: they open at once, also without
// a connection, and Firestore is asked again only when they are old. Signing out removes them.
import {useSyncExternalStore} from 'react'
import type {Plan} from '../types/plan'
import {parseContent} from './plan'

export interface KeptPlans {
    ownerUid: string
    /** newest change first, as far as this device knows */
    plans: Plan[]
    /** when each plan was last read or saved, by its ID */
    checked: Record<string, number>
    /** when `plans` was last the whole list; 0 if it has to be read again, null if it never was */
    listed: number | null
}

const KEY = 'plans'

/** How long a plan is shown without asking whether another device changed it */
export const FRESH_MS = 60 * 60 * 1000

let kept: KeptPlans | null = null
let loaded = false
const listeners = new Set<() => void>()

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function readPlan(raw: unknown): Plan | null {
    const content = parseContent(raw)
    if (!content || !isObject(raw) || typeof raw.id !== 'string') return null
    return {...content, id: raw.id, shareId: typeof raw.shareId === 'string' ? raw.shareId : null}
}

/** null if nothing is stored, or if any of it cannot be read */
function read(): KeptPlans | null {
    try {
        const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
        if (!isObject(raw) || typeof raw.ownerUid !== 'string' || !Array.isArray(raw.plans) || !isObject(raw.checked)) return null
        const plans = raw.plans.map(readPlan)
        if (!plans.every((plan) => plan !== null)) return null
        const checked = Object.entries(raw.checked).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
        return {
            ownerUid: raw.ownerUid,
            plans,
            checked: Object.fromEntries(checked),
            listed: typeof raw.listed === 'number' ? raw.listed : null,
        }
    } catch {
        return null
    }
}

export function keptPlans(): KeptPlans | null {
    if (!loaded) {
        kept = read()
        loaded = true
    }
    return kept
}

function set(next: KeptPlans | null) {
    kept = next
    loaded = true
    try {
        if (next) localStorage.setItem(KEY, JSON.stringify(next))
        else localStorage.removeItem(KEY)
    } catch {
        // Full or blocked: they are then kept until the page closes. What was stored before is out of date.
        try {
            localStorage.removeItem(KEY)
        } catch {
            // then nothing was stored either
        }
    }
    listeners.forEach((notify) => notify())
}

/** Keeps plans for this person only, and forgets those of anyone else. null is nobody. */
export function keepPlansOf(uid: string | null) {
    if ((keptPlans()?.ownerUid ?? null) === uid) return
    set(uid === null ? null : {ownerUid: uid, plans: [], checked: {}, listed: null})
}

/** Changes what is kept, unless someone else has signed in since. */
function change(uid: string, make: (old: KeptPlans) => Partial<KeptPlans>) {
    const old = keptPlans()
    if (old?.ownerUid === uid) set({...old, ...make(old)})
}

export const keepList = (uid: string, plans: Plan[]) => change(uid, () => {
    const now = Date.now()
    return {plans, checked: Object.fromEntries(plans.map(({id}) => [id, now])), listed: now}
})

/** `changed` puts it first in the list. */
export const keepPlan = (uid: string, plan: Plan, changed: boolean) => change(uid, ({plans, checked}) => ({
    plans: !changed && plans.some(({id}) => id === plan.id)
        ? plans.map((old) => old.id === plan.id ? plan : old)
        : [plan, ...plans.filter(({id}) => id !== plan.id)],
    checked: {...checked, [plan.id]: Date.now()},
}))

export const dropPlan = (uid: string, planId: string) => change(uid, ({plans, checked}) => ({
    plans: plans.filter(({id}) => id !== planId),
    checked: {...checked, [planId]: 0},
}))

/** What is stored for this plan is uncertain, so it is read again the next time. */
export const doubtPlan = (uid: string, planId: string) => change(uid, ({checked, listed}) => ({
    checked: {...checked, [planId]: 0},
    listed: listed && 0,
}))

/** A time in the future comes from a clock that was wrong. */
const isRecent = (time: number | null | undefined) => {
    const age = Date.now() - (time ?? 0)
    return age >= 0 && age < FRESH_MS
}

export const isPlanFresh = (planId: string): boolean => isRecent(keptPlans()?.checked[planId])
export const isListFresh = (): boolean => isRecent(keptPlans()?.listed)

function subscribe(notify: () => void) {
    // another tab changed it
    const onStorage = ({key}: StorageEvent) => {
        if (key !== null && key !== KEY) return
        loaded = false
        notify()
    }
    listeners.add(notify)
    window.addEventListener('storage', onStorage)
    return () => {
        listeners.delete(notify)
        window.removeEventListener('storage', onStorage)
    }
}

export const useKeptPlans = (): KeptPlans | null => useSyncExternalStore(subscribe, keptPlans)
