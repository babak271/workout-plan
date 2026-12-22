import {useEffect, useMemo, useSyncExternalStore} from 'react'
import {parseHash, type Route, toHash} from './route'

// Shared by every component: while there are unsaved changes, the hash of the page that has them.
let guarded: string | null = null
let leaving = () => {}
const subscribers = new Set<() => void>()

/** Asks if there are unsaved changes. True means go ahead. */
function mayLeave(): boolean {
    if (guarded === null) return true
    if (!window.confirm('Leave without saving?')) return false
    guarded = null
    leaving()
    return true
}

// the Back button, a link or the address bar; the browser has already changed the hash
window.addEventListener('hashchange', () => {
    if (guarded !== null && location.hash !== guarded) {
        const stay = guarded
        if (!mayLeave()) history.pushState(null, '', stay)
    }
    subscribers.forEach((notify) => notify())
})

function subscribe(notify: () => void) {
    subscribers.add(notify)
    return () => { subscribers.delete(notify) }
}

// until the person has agreed to leave, the page with unsaved changes stays
const currentHash = () => guarded ?? location.hash

/** With `replace`, Back skips the page being left. */
function go(route: Route, {replace = false} = {}) {
    const hash = toHash(route)
    if (hash === toHash(parseHash(location.hash)) || !mayLeave()) return
    if (replace) location.replace(hash)
    else location.hash = hash
}

/** While `dirty`, leaving the current page inside the app asks first. `onLeave` runs when the person agrees. */
function setGuard(dirty: boolean, onLeave = () => {}) {
    guarded = dirty ? location.hash : null
    leaving = onLeave
}

export function useRoute() {
    const hash = useSyncExternalStore(subscribe, currentHash)
    const route = useMemo(() => parseHash(hash), [hash])
    return {route, go, setGuard}
}

/**
 * While `dirty`, asks before leaving the page, and before closing or reloading it.
 * `onLeave` runs when the person agrees to leave, but not when the page closes. Keep it in a useCallback.
 */
export function useUnsavedGuard(dirty: boolean, onLeave: () => void) {
    useEffect(() => {
        if (!dirty) return
        const ask = (event: BeforeUnloadEvent) => {
            event.preventDefault()
            event.returnValue = true // older browsers only look at this
        }
        setGuard(true, onLeave)
        window.addEventListener('beforeunload', ask)
        return () => {
            setGuard(false)
            window.removeEventListener('beforeunload', ask)
        }
    }, [dirty, onLeave])
}
