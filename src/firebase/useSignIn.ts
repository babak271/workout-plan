import {useState} from 'react'
import {errorMessage, ServiceError} from './errors'
import {useSession} from './session'
import {useAttempt} from './useAttempt'

interface SignInOptions {
    /** what the button says when it can sign someone in */
    label?: string
    /** the page is no use without the service, so say at once when it cannot be reached */
    needed?: boolean
    /** The session may not have its new store yet. */
    onSignedIn?: () => void
}

/** What a sign-in button says and does, and the message to show with it. No `onClick` means disabled. */
export function useSignIn({label = 'Sign in', needed = false, onSignedIn}: SignInOptions = {}) {
    const {status, signIn, retry} = useSession()
    const {message, run} = useAttempt()
    // someone wants to sign in, so from now on say when the service cannot be reached
    const [wanted, setWanted] = useState(needed)

    if (status === 'loading') return {label: wanted ? 'Connecting…' : label}
    if (status === 'unavailable') {
        return wanted
            ? {label: 'Try again', onClick: retry, message: errorMessage(new ServiceError('unreachable'))}
            : {label, onClick: () => setWanted(true)}
    }
    return {
        label,
        message,
        // signIn is called directly from the tap, or the browser blocks its window
        onClick: () => run(async () => {
            if (await signIn()) onSignedIn?.()
        }),
    }
}
