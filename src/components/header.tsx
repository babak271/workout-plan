import Button from './button.tsx'
import {ErrorText} from './notices.tsx'
import {useSession} from '../firebase/session.tsx'
import {useAttempt} from '../firebase/useAttempt.ts'
import {useSignIn} from '../firebase/useSignIn.ts'

/** What the button to sign in or out says and does, and the message to show with it */
function useAccount() {
    const {status, signOut} = useSession()
    const signingIn = useSignIn()
    const signingOut = useAttempt()

    return status === 'signedIn'
        ? {label: 'Sign out', onClick: () => signingOut.run(signOut), message: signingOut.message}
        : signingIn
}

export function AccountButton() {
    const {label, onClick, message} = useAccount()
    return (
        <>
            <Button disabled={!onClick} onClick={onClick}>{label}</Button>
            {message && <div className="w-full"><ErrorText>{message}</ErrorText></div>}
        </>
    )
}

export default function Header() {
    return (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-3.5 pb-1">
            <p className="font-bold">Workout Plan</p>
            <AccountButton/>
        </header>
    )
}
