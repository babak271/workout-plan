import {useState} from 'react'
import {errorMessage, ServiceError} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'

export default function Header() {
    const {status, signIn, signOut, retry} = useSession()
    // the last thing that went wrong, and the status it happened in: any change of status outdates it
    const [failure, setFailure] = useState<{ error: unknown, status: string }>()
    // someone wants to sign in, so from now on say when the service cannot be reached
    const [wanted, setWanted] = useState(false)

    const attempt = async (action: () => Promise<unknown>) => {
        setFailure(undefined)
        try {
            await action()
        } catch (error) {
            setFailure({error, status})
        }
    }

    const button = {
        loading: {label: wanted ? 'Connecting…' : 'Sign in', onClick: undefined},
        signedOut: {label: 'Sign in', onClick: () => attempt(signIn)},
        signedIn: {label: 'Sign out', onClick: () => attempt(signOut)},
        unavailable: wanted
            ? {label: 'Try again', onClick: retry}
            : {label: 'Sign in', onClick: () => setWanted(true)},
    }[status]

    let message: string | undefined
    if (status === 'unavailable' && wanted) message = errorMessage(new ServiceError('unreachable'))
    else if (failure?.status === status) message = errorMessage(failure.error)

    return (
        <header className="border-b border-slate-200">
            <div className="relative flex min-h-15 items-center justify-center">
                <p className="text-lg">Workout Plan</p>
                <button
                    type="button"
                    disabled={!button.onClick}
                    className="absolute right-2 min-h-11 cursor-pointer rounded-xl px-3 text-sm text-pink-700 disabled:cursor-default disabled:text-gray-500"
                    onClick={button.onClick}
                >
                    {button.label}
                </button>
            </div>
            {message && <p role="alert" className="px-4 pb-3 text-center text-sm text-red-700">{message}</p>}
        </header>
    )
}
