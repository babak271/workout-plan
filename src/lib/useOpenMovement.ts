import {useCallback, useEffect, useState} from 'react'

const inHistory = (): boolean => Boolean((history.state as { movement?: string } | null)?.movement)

/**
 * Which movement is open. With `fullScreen` it is a page of its own to people, so the Back button closes it.
 */
export function useOpenMovement(fullScreen: boolean) {
    const [openId, setOpenId] = useState<string | null>(null)

    useEffect(() => {
        const handleBack = () => { if (!inHistory()) setOpenId(null) }
        window.addEventListener('popstate', handleBack)
        return () => window.removeEventListener('popstate', handleBack)
    }, [])

    const open = useCallback((id: string) => {
        if (fullScreen) history.pushState({movement: id}, '')
        setOpenId(id)
    }, [fullScreen])

    const close = useCallback(() => {
        setOpenId(null)
        if (inHistory()) history.back()
    }, [])

    return {openId, open, close}
}
