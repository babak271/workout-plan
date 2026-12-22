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
import {emulated, firebaseConfig} from './config'
import {errorCode, ServiceError, TIMEOUT_MS, toServiceError} from './errors'
import {createPlanStore, type PlanStore} from './store'

if (!firebaseConfig) throw new Error('There is no Firebase project yet')

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
const db = getFirestore(app)

if (emulated) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true})
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

/** Calls back once it is known who is signed in, and at every change. Returns the function that stops it. */
export function onUser(callback: (uid: string | null, store: PlanStore) => void): () => void {
    return onAuthStateChanged(auth, (user) => {
        const uid = user?.uid ?? null
        callback(uid, createPlanStore(db, uid))
    })
}

const CANCELLED: unknown[] = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']

// The only sign that Firebase got as far as opening its window. The newest sign-in listens, as it cancels the others.
let onWindowOpen = () => {}
const openWindow = window.open
window.open = (...args) => {
    onWindowOpen()
    return openWindow.apply(window, args)
}

/**
 * Before opening the window, Firebase may have to load a Google script, which can hang for minutes
 * where Google is blocked. Throws `unreachable` if there is no window in time.
 * Once there is, the person may take as long as they need.
 */
async function unlessNoWindowOpens<T>(signIn: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const noWindow = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ServiceError('unreachable')), TIMEOUT_MS)
    })
    onWindowOpen = () => clearTimeout(timer)
    try {
        return await Promise.race([signIn(), noWindow])
    } finally {
        clearTimeout(timer)
    }
}

/** Call it directly from a tap, or the browser blocks the window. False means the person cancelled. */
export async function signIn(): Promise<boolean> {
    try {
        await unlessNoWindowOpens(() => signInWithPopup(auth, new GoogleAuthProvider()))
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
