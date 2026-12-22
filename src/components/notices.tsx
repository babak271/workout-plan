// What a page shows when it has no plan to show
import type {ReactNode, Ref} from 'react'
import {errorMessage} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import {useSignIn} from '../firebase/useSignIn.ts'
import type {Load} from '../lib/useLoad.ts'
import Button from './button.tsx'

export function Notice({children}: { children: ReactNode }) {
    return <div className="flex flex-col items-center gap-3 px-4 py-4 text-center text-sm text-gray-600">{children}</div>
}

export const PageTitle = ({children, ref}: { children: string, ref?: Ref<HTMLHeadingElement> }) => (
    <h1 ref={ref} tabIndex={-1} dir="auto" className="px-2 pt-6 text-center break-words text-2xl font-medium text-gray-900 outline-none">{children}</h1>
)

export const ErrorText = ({children}: { children: string }) => <p role="alert" className="text-sm text-red-700">{children}</p>

export function ErrorWithRetry({message, onRetry}: { message: string, onRetry: () => void }) {
    return (
        <Notice>
            <ErrorText>{message}</ErrorText>
            <Button onClick={onRetry}>Try again</Button>
        </Notice>
    )
}

export const Waiting = ({children}: { children: string }) => <Notice><p role="status">{children}</p></Notice>

export const HomeLink = () => (
    <a href="#/" className="flex min-h-11 items-center text-pink-700 underline">Go to the home page</a>
)

export const PlanNotFound = () => (
    <Notice>
        <p>We can't find this plan. It may have been deleted, or it belongs to another account.</p>
        <HomeLink/>
    </Notice>
)

interface SignInNoticeProps {
    children?: ReactNode
    label?: string
    needed?: boolean
    onSignedIn?: () => void
}

/** A button to sign in, under the reason for it */
export function SignInNotice({children, ...options}: SignInNoticeProps) {
    const {label, onClick, message} = useSignIn(options)
    return (
        <Notice>
            {children}
            {message && <ErrorText>{message}</ErrorText>}
            <Button primary disabled={!onClick} onClick={onClick}>{label}</Button>
        </Notice>
    )
}

/** Why the plan of a usePlan is not there: not signed in, still loading, failed, or no such plan */
export function PlanNotice({title, load}: { title: string, load: Load<unknown> }) {
    const {status} = useSession()
    return (
        <>
            <PageTitle>{title}</PageTitle>
            {status !== 'signedIn' ? <SignInNotice needed><p>Sign in to open this plan.</p></SignInNotice>
                : load.state === 'loading' ? <Waiting>Loading…</Waiting>
                : load.state === 'failed' ? <ErrorWithRetry message={errorMessage(load.error)} onRetry={load.retry}/>
                : <PlanNotFound/>}
        </>
    )
}
