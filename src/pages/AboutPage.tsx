import type {ReactNode} from 'react'
import {HomeLink, Notice, PageTitle} from '../components/notices.tsx'

const Link = ({href, children}: { href: string, children: ReactNode }) => (
    <a href={href} className="text-pink-700 underline">{children}</a>
)

/** The credit that the licence of the drawings asks for, and what is stored */
export default function AboutPage() {
    return (
        <>
            <PageTitle>About</PageTitle>
            <Notice>
                <p>
                    The exercise drawings and steps come from <Link href="https://github.com/everkinetic/data">Everkinetic</Link>,
                    licensed under <Link href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Link>.
                    The drawings are unchanged.
                </p>
                <p>Your saved plans are stored in Google Firebase, private to your account unless you share a link.</p>
                <HomeLink/>
            </Notice>
        </>
    )
}
