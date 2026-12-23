import {useSyncExternalStore} from 'react'

const SIDE = '(min-width: 768px)'
const DESKTOP = '(min-width: 1200px)'

/** phone: one column. side: the list and what is open side by side. desktop: a sidebar as well. */
export type Layout = 'phone' | 'side' | 'desktop'

const matches = (query: string) => window.matchMedia?.(query).matches ?? false
const current = (): Layout => matches(DESKTOP) ? 'desktop' : matches(SIDE) ? 'side' : 'phone'

function subscribe(notify: () => void) {
    const queries = window.matchMedia ? [SIDE, DESKTOP].map((query) => window.matchMedia(query)) : []
    queries.forEach((query) => query.addEventListener?.('change', notify))
    return () => queries.forEach((query) => query.removeEventListener?.('change', notify))
}

export const useLayout = (): Layout => useSyncExternalStore(subscribe, current)
