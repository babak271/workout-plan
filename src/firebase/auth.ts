// Everything that talks to Firebase. Load it with import('./auth'), to keep Firebase out of the first bundle.
import {initializeApp} from 'firebase/app'
import {
    connectAuthEmulator,
    getAuth,
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithPopup,
    signOut as firebaseSignOut,
} from 'firebase/auth'
import {connectFirestoreEmulator, getFirestore} from 'firebase/firestore/lite'
import {keepPlansOf} from '../lib/kept_plans'
import {emulated, firebaseConfig} from './config'
import {errorCode, ServiceError, TIMEOUT_MS, toServiceError} from './errors'
import {keepingStore} from './keeping_store'
import {createPlanStore, type PlanStore} from './store'

if (!firebaseConfig) throw new Error('There is no Firebase project yet')

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
const db = getFirestore(app)
// An app without Auth. Requests of the other one wait until it is known who is signed in, and that
// can wait for a Google script that hangs where Google is blocked.
const visitorDb = getFirestore(initializeApp(firebaseConfig, 'visitor'))

if (emulated) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true})
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
    connectFirestoreEmulator(visitorDb, '127.0.0.1', 8080)
}

/** For getShare, without waiting for anything else. */
export const visitorStore = createPlanStore(visitorDb, null)

/** Calls back once it is known who is signed in, and at every change. Returns the function that stops it. */
export function onUser(callback: (uid: string | null, store: PlanStore) => void): () => void {
    return onAuthStateChanged(auth, (user) => {
        const uid = user?.uid ?? null
        keepPlansOf(uid)
        const store = createPlanStore(db, uid)
        callback(uid, uid === null ? store : keepingStore(store, uid))
    })
}

const CANCELLED: unknown[] = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']

const windowListeners = new Set<() => void>()
let originalOpen = window.open

/**
 * Calls back when something opens a window, which is the only sign that Firebase got that far.
 * window.open is replaced from the first listener until the last one has stopped, as sign-ins can overlap.
 * Returns the function that stops it.
 */
function onWindowOpen(listener: () => void): () => void {
    if (windowListeners.size === 0) {
        originalOpen = window.open
        window.open = (...args) => {
            windowListeners.forEach((notify) => notify())
            return originalOpen.apply(window, args)
        }
    }
    windowListeners.add(listener)
    return () => {
        windowListeners.delete(listener)
        if (windowListeners.size === 0) window.open = originalOpen
    }
}

/**
 * Before opening the window, Firebase may have to load a Google script, which can hang for minutes
 * where Google is blocked. Throws `unreachable` if there is no window in time.
 * Once there is, the person may take as long as they need.
 */
async function unlessNoWindowOpens<T>(signIn: () => Promise<T>): Promise<T> {
    // In an iOS Home Screen app Firebase clicks a link instead, so there is no telling when the window opens.
    if ((navigator as { standalone?: boolean }).standalone) return signIn()

    let timer: ReturnType<typeof setTimeout> | undefined
    const noWindow = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ServiceError('unreachable')), TIMEOUT_MS)
    })
    const stopListening = onWindowOpen(() => clearTimeout(timer))
    try {
        return await Promise.race([signIn(), noWindow])
    } finally {
        clearTimeout(timer)
        stopListening()
    }
}

const google = new GoogleAuthProvider()
google.setCustomParameters({prompt: 'select_account'}) // phones are shared

/** Call it directly from a tap, or the browser blocks the window. False means the person cancelled. */
export async function signIn(): Promise<boolean> {
    try {
        await unlessNoWindowOpens(() => signInWithPopup(auth, google))
        return true
    } catch (error) {
        if (CANCELLED.includes(errorCode(error))) return false
        throw toServiceError(error)
    }
}

export async function signOut(): Promise<void> {
    try {
        await firebaseSignOut(auth)
    } catch (error) {
        throw toServiceError(error)
    }
}
