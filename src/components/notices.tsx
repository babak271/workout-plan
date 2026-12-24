// What a page shows when it has no plan to show
import type {ReactNode, Ref} from 'react'
import {errorMessage} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import {useSignIn} from '../firebase/useSignIn.ts'
import type {Load} from '../lib/useLoad.ts'
import Button from './button.tsx'
import Icon from './icon.tsx'

export function Notice({children}: { children: ReactNode }) {
    return <div className="flex flex-col items-start gap-4 px-5 py-4 text-base">{children}</div>
}

export const PageTitle = ({children, ref}: { children: string, ref?: Ref<HTMLHeadingElement> }) => (
    <h1 ref={ref} tabIndex={-1} dir="auto" className="display px-5 pt-4 min-[1200px]:pt-7 text-[2.75rem] break-words xl:text-[4rem] outline-none">{children}</h1>
)

export const ErrorText = ({children}: { children: string }) => (
    <div className="flex items-start gap-2 rounded-xl border-2 border-ink bg-white px-3 py-2 text-left text-[0.9375rem] font-semibold">
        <Icon name="alert" className="h-5 w-5"/>
        <p role="alert">{children}</p>
    </div>
)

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
    <a href="#/" className="flex min-h-11 items-center font-semibold underline">Go to the home page</a>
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
