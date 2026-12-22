import {useSession} from '../firebase/session.tsx'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useSignIn} from '../firebase/useSignIn.ts'

export default function Header() {
    const {status, signOut} = useSession()
    const signingIn = useSignIn()
    const signingOut = useAttempt()

    const {label, onClick, message} = status === 'signedIn'
        ? {label: 'Sign out', onClick: () => signingOut.run(signOut), message: signingOut.message}
        : signingIn

    return (
        <header className="border-b border-slate-200">
            <div className="relative flex min-h-15 items-center justify-center">
                <p className="text-lg">Workout Plan</p>
                <button
                    type="button"
                    disabled={!onClick}
                    className="absolute right-2 min-h-11 cursor-pointer rounded-xl px-3 text-sm text-pink-700 disabled:cursor-default disabled:text-gray-500"
                    onClick={onClick}
                >
                    {label}
                </button>
            </div>
            {message && <p role="alert" className="px-4 pb-3 text-center text-sm text-red-700">{message}</p>}
        </header>
    )
}
