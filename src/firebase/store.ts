// The lite version: the full one queues writes while offline, so a save that "failed" could go through later.
import {
    collection,
    doc,
    type DocumentReference,
    type DocumentSnapshot,
    type Firestore,
    getDoc,
    getDocs,
    query,
    runTransaction,
    serverTimestamp,
    type Timestamp,
    type Transaction,
    where,
} from 'firebase/firestore/lite'
import {fingerprint, newId, parseContent} from '../lib/plan'
import type {Plan, PlanContent} from '../types/plan'
import {errorCode, ServiceError, toServiceError, withTimeout} from './errors'

/** Every method throws only ServiceError. */
export interface PlanStore {
    /** newest change first */
    list(): Promise<Plan[]>
    get(id: string): Promise<Plan | null>
    /**
     * Creates or updates. Keeps the share ID and the creation time.
     * With `known`, the fingerprints of all that may be replaced, it writes nothing if something else
     * is stored, and returns the fingerprint of that. Otherwise it returns null.
     */
    save(id: string, content: PlanContent, known?: string[]): Promise<string | null>
    /** Deletes the plan and its share. */
    remove(plan: Plan): Promise<void>
    /**
     * Puts the plan as it is stored now behind its link. Returns the share ID.
     * Without a `plan.shareId` it creates the link if there is none. With one it never does:
     * if sharing was stopped elsewhere, nothing changes and it returns null.
     */
    share(plan: Plan): Promise<string | null>
    /** Turns the link off, also one that a share which timed out may still be making. */
    unshare(plan: Plan): Promise<void>
    /** Works signed out. */
    getShare(shareId: string): Promise<PlanContent | null>
}

/** What Firestore says when another write came between a transaction's read and its own write */
const CONFLICTS: unknown[] = ['aborted', 'failed-precondition', 'already-exists']
const MAX_ATTEMPTS = 5

/** The fields a plan and its share have in common; the rules refuse any others. */
const contentFields = ({name, description, days}: PlanContent) => ({name, description, days})

/** null if the document is not a readable plan */
function toPlan(snapshot: DocumentSnapshot): Plan | null {
    const content = parseContent(snapshot.data())
    const shareId: unknown = snapshot.get('shareId')
    return content && {...content, id: snapshot.id, shareId: typeof shareId === 'string' ? shareId : null}
}

function valid<T>(parsed: T | null): T {
    if (parsed === null) throw new ServiceError('invalid')
    return parsed
}

/** The plans of the user `uid`. Signed out (null), only getShare works. */
export function createPlanStore(db: Firestore, uid: string | null): PlanStore {
    const planRef = (id: string) => doc(db, 'plans', id)
    const shareRef = (shareId: string) => doc(db, 'shares', shareId)

    async function request<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
        try {
            return await withTimeout(call)
        } catch (error) {
            throw toServiceError(error)
        }
    }

    /**
     * Reads the stored plan, then does all of `write` or none of it, and only if the plan has not
     * changed in between. An attempt that timed out can therefore not undo a later one.
     */
    async function change<T>(
        id: string,
        write: (transaction: Transaction, stored: DocumentSnapshot, ref: DocumentReference) => T,
    ): Promise<T> {
        // one time limit for all attempts together
        return request(async (signal) => {
            for (let attempt = 1; ; attempt++) {
                signal.throwIfAborted()
                try {
                    return await runTransaction(db, async (transaction) => {
                        const ref = planRef(id)
                        const stored = await transaction.get(ref)
                        signal.throwIfAborted()
                        return write(transaction, stored, ref)
                    }, {maxAttempts: 1}) // Firestore's own retries take seconds and would outlive the timeout
                } catch (error) {
                    if (attempt === MAX_ATTEMPTS || !CONFLICTS.includes(errorCode(error))) throw error
                }
            }
        })
    }

    function requireUser() {
        if (uid === null) throw new ServiceError('unknown', 'signed out')
    }

    return {
        async list() {
            requireUser()
            const mine = query(collection(db, 'plans'), where('ownerUid', '==', uid))
            const {docs} = await request(() => getDocs(mine))
            // sorted here, because Firestore would need an index created by hand
            const changed = (snapshot: DocumentSnapshot) => (snapshot.get('updatedAt') as Timestamp).toMillis()
            return docs
                .sort((a, b) => changed(b) - changed(a))
                .map(toPlan)
                .filter((plan) => plan !== null)
        },

        async get(id) {
            requireUser()
            const snapshot = await request(() => getDoc(planRef(id)))
            return snapshot.exists() ? valid(toPlan(snapshot)) : null
        },

        async save(id, content, known) {
            requireUser()
            return change(id, (transaction, stored, ref) => {
                if (known && stored.exists()) {
                    const current = fingerprint(stored.data())
                    if (current !== fingerprint(content) && !known.includes(current)) return current
                }
                const fields = {...contentFields(content), updatedAt: serverTimestamp()}
                if (stored.exists()) transaction.update(ref, fields)
                else transaction.set(ref, {...fields, ownerUid: uid, shareId: null, createdAt: serverTimestamp()})
                return null
            })
        },

        // The next three go by the stored plan: `plan` may be out of date.

        async remove(plan) {
            requireUser()
            await change(plan.id, (transaction, stored, ref) => {
                const shareId = stored.get('shareId')
                if (shareId) transaction.delete(shareRef(shareId))
                transaction.delete(ref)
            })
        },

        async share(plan) {
            requireUser()
            return change(plan.id, (transaction, stored, ref) => {
                if (!stored.exists()) throw new ServiceError('unknown', 'the plan was deleted')
                if (plan.shareId && !stored.get('shareId')) return null
                const shareId: string = stored.get('shareId') ?? newId()
                transaction.update(ref, {shareId, updatedAt: serverTimestamp()})
                transaction.set(shareRef(shareId), {
                    ...valid(parseContent(stored.data())), ownerUid: uid, planId: plan.id, sharedAt: serverTimestamp(),
                })
                return shareId
            })
        },

        async unshare(plan) {
            requireUser()
            await change(plan.id, (transaction, stored, ref) => {
                if (!stored.exists()) return
                const shareId = stored.get('shareId')
                if (shareId) transaction.delete(shareRef(shareId))
                // Also without a share: a first share that timed out can then no longer go through.
                transaction.update(ref, {shareId: null, updatedAt: serverTimestamp()})
            })
        },

        async getShare(shareId) {
            const snapshot = await request(() => getDoc(shareRef(shareId)))
            return snapshot.exists() ? valid(parseContent(snapshot.data())) : null
        },
    }
}
