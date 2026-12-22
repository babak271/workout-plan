import {createContext, type ReactNode, useContext, useEffect, useMemo, useState} from 'react'
import {firebaseConfig} from './config'
import {logCause, ServiceError, TIMEOUT_MS} from './errors'
import type {PlanStore} from './store'

interface Session {
    status: 'loading' | 'signedOut' | 'signedIn' | 'unavailable'
    /** null while loading or unavailable. Signed out, only getShare works. Each user gets a new store. */
    store: PlanStore | null
    /**
     * Opens shared plans, whoever is signed in and also before that is known. Always the same one,
     * null until Firebase has loaded.
     */
    visitorStore: Pick<PlanStore, 'getShare'> | null
    /** Who is signed in, to notice when it is someone else. Never show or log it. */
    uid: string | null
    /**
     * False means the person cancelled. Call it directly from a tap, once the status is not 'loading'.
     * Afterwards, use the store of the next render: the one from before still belongs to nobody.
     */
    signIn(): Promise<boolean>
    signOut(): Promise<void>
    /** Connects again after 'unavailable'. */
    retry(): void
}

type Connection = Pick<Session, 'status' | 'store' | 'uid'> & {
    auth: Pick<typeof import('./auth'), 'signIn' | 'signOut'> | null
}

const LOADING: Connection = {status: 'loading', store: null, uid: null, auth: null}
const UNAVAILABLE: Connection = {status: 'unavailable', store: null, uid: null, auth: null}

const SessionContext = createContext<Session | null>(null)

/** Connects to Firebase after the first render; nothing below it has to wait. */
export function SessionProvider({children}: { children: ReactNode }) {
    const [connection, setConnection] = useState(firebaseConfig ? LOADING : UNAVAILABLE)
    const [visitorStore, setVisitorStore] = useState<Session['visitorStore']>(null)
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (!firebaseConfig) return
        let active = true
        let unsubscribe = () => {}
        // an answer that comes later still counts
        const timer = setTimeout(() => setConnection(UNAVAILABLE), TIMEOUT_MS)
        import('./auth').then((auth) => {
            if (!active) return
            setVisitorStore(auth.visitorStore)
            unsubscribe = auth.onUser((uid, store) => {
                clearTimeout(timer)
                setConnection({status: uid === null ? 'signedOut' : 'signedIn', store, uid, auth})
            })
        }).catch((error) => {
            logCause(error)
            clearTimeout(timer)
            if (active) setConnection(UNAVAILABLE)
        })
        return () => {
            active = false
            clearTimeout(timer)
            unsubscribe()
        }
    }, [attempt])

    const session = useMemo((): Session => {
        const {status, store, uid, auth} = connection
        return {
            status,
            store,
            visitorStore,
            uid,
            async signIn() {
                if (!auth) throw new ServiceError('unreachable')
                return auth.signIn()
            },
            async signOut() {
                await auth?.signOut()
            },
            retry() {
                if (!firebaseConfig) return
                setConnection(LOADING)
                setAttempt((n) => n + 1)
            },
        }
    }, [connection, visitorStore])

    return <SessionContext value={session}>{children}</SessionContext>
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useSession(): Session {
    const session = useContext(SessionContext)
    if (!session) throw new Error('useSession needs a SessionProvider')
    return session
}
