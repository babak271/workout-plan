import {useCallback, useEffect, useState} from 'react'

const inHistory = (): boolean => Boolean((history.state as { movement?: string } | null)?.movement)

/** An entry for a movement that is not open, as after a reload, must not pass for one that is. */
const clearEntry = () => { if (inHistory()) history.replaceState(null, '') }

/**
 * Which movement is open. With `fullScreen` it is a page of its own to people, so the Back button closes it.
 */
export function useOpenMovement(fullScreen: boolean) {
    const [openId, setOpenId] = useState<string | null>(null)

    useEffect(() => {
        const handleBack = () => {
            clearEntry()
            setOpenId(null)
        }
        clearEntry()
        window.addEventListener('popstate', handleBack)
        return () => window.removeEventListener('popstate', handleBack)
    }, [])

    // not when it is opened, as it may only fill the screen later, when a phone is turned
    useEffect(() => {
        if (fullScreen && openId !== null && !inHistory()) history.pushState({movement: openId}, '')
    }, [fullScreen, openId])

    const close = useCallback(() => {
        setOpenId(null)
        if (inHistory()) history.back()
    }, [])

    return {openId, open: setOpenId as (id: string) => void, close}
}
