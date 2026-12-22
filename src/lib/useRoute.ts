import {useMemo, useSyncExternalStore} from 'react'
import {parseHash, type Route, toHash} from './route'

// Shared by every component: while there are unsaved changes, the hash of the page that has them.
let guarded: string | null = null
const subscribers = new Set<() => void>()

/** Asks if there are unsaved changes. True means go ahead. */
function mayLeave(): boolean {
    if (guarded !== null && !window.confirm('Leave without saving?')) return false
    guarded = null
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

function go(route: Route) {
    const hash = toHash(route)
    if (hash !== toHash(parseHash(location.hash)) && mayLeave()) location.hash = hash
}

/** While `dirty`, leaving the current page inside the app asks first. */
function setGuard(dirty: boolean) {
    guarded = dirty ? location.hash : null
}

export function useRoute() {
    const hash = useSyncExternalStore(subscribe, currentHash)
    const route = useMemo(() => parseHash(hash), [hash])
    return {route, go, setGuard}
}
