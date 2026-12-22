import {useCallback, useEffect, useRef, useState} from 'react'
import {errorMessage} from './errors'
import {useSession} from './session'

/** Runs what someone asked for, and says what went wrong. Signing in or out outdates the message. */
export function useAttempt() {
    const {status, uid} = useSession()
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState<string>()
    const mounted = useRef(true)

    const [seen, setSeen] = useState({status, uid})
    if (seen.status !== status || seen.uid !== uid) {
        setSeen({status, uid})
        setMessage(undefined)
    }

    useEffect(() => {
        mounted.current = true
        return () => { mounted.current = false }
    }, [])

    /** `then` runs after a success, unless the person has left the page meanwhile. */
    const run = useCallback(async (action: () => Promise<unknown>, then?: () => void) => {
        setBusy(true)
        setMessage(undefined)
        try {
            await action()
            if (mounted.current) then?.()
        } catch (error) {
            setMessage(errorMessage(error))
        } finally {
            setBusy(false)
        }
    }, [])

    return {busy, message, run}
}
