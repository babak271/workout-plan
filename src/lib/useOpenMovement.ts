import {useCallback, useEffect, useState} from 'react'

const inHistory = (): string | null => (history.state as { movement?: string } | null)?.movement ?? null

/** An entry for a movement that is not open must not pass for one that is. */
const clearEntry = () => { if (inHistory() !== null) history.replaceState(null, '') }

/**
 * Which movement is open. With `fullScreen` it is a page of its own to people, so the Back button closes it.
 * Its entry in the history outlives a reload: the movement is then open again, if `canReopen` says so.
 */
export function useOpenMovement(fullScreen: boolean, canReopen: (id: string) => boolean) {
    const [openId, setOpenId] = useState<string | null>(() => {
        const id = inHistory()
        return id !== null && canReopen(id) ? id : null
    })

    useEffect(() => {
        const handleBack = () => {
            clearEntry()
            setOpenId(null)
        }
        window.addEventListener('popstate', handleBack)
        return () => window.removeEventListener('popstate', handleBack)
    }, [])

    // not when it is opened, as it may only fill the screen later, when a phone is turned
    useEffect(() => {
        if (openId === null) return clearEntry()
        if (!fullScreen || inHistory() === openId) return
        // going on to the next movement stays on the same entry
        if (inHistory() === null) history.pushState({movement: openId}, '')
        else history.replaceState({movement: openId}, '')
    }, [fullScreen, openId])

    const close = useCallback(() => {
        setOpenId(null)
        if (inHistory() !== null) history.back()
    }, [])

    return {openId, open: setOpenId as (id: string) => void, close}
}
