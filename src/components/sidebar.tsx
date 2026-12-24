import type {Ref} from 'react'
import classNames from 'classnames'
import {toHash} from '../lib/route.ts'
import {AccountButton} from './header.tsx'
import Icon from './icon.tsx'
import {usePages} from './pages.ts'

const link = (current: boolean) => classNames(
    'flex mx-3 min-h-12 w-[calc(100%-24px)] items-center gap-3 rounded-xl px-3 text-start focus-visible:-outline-offset-4 enabled:cursor-pointer disabled:opacity-50',
    current ? 'bg-ink font-extrabold text-white focus-visible:outline-white' : 'font-medium hover:bg-white/50',
)

/** On a wide screen, in place of the header and the footer. `daysRef` gets the element for the days of a plan. */
export default function Sidebar({homePlanId, daysRef}: { homePlanId: string, daysRef: Ref<HTMLDivElement> }) {
    const {pages, onAbout} = usePages(homePlanId)
    return (
        <nav aria-label="Main" className="sticky top-0 flex h-dvh w-60 shrink-0 flex-col justify-between gap-6 overflow-y-auto border-r-2 border-ink py-6">
            <div className="flex min-h-40 flex-1 flex-col gap-5">
                <p className="display px-6 text-2xl">Workout Plan</p>
                {/* only the days scroll, so that the links stay in view */}
                <div ref={daysRef} role="group" aria-label="Days" className="min-h-0 overflow-y-auto"/>
            </div>
            <div className="shrink-0">
                {pages.map(({label, icon, current, onClick}) => (
                    <button key={label} type="button" aria-current={current ? 'page' : undefined} disabled={!onClick} className={link(current)} onClick={onClick}>
                        <Icon name={icon}/>
                        {label}
                    </button>
                ))}
                <a href={toHash({page: 'about'})} aria-current={onAbout ? 'page' : undefined} className={link(onAbout)}>
                    <Icon name="about"/>
                    About
                </a>
                <div className="flex flex-col items-start gap-3 px-6 pt-4"><AccountButton/></div>
            </div>
        </nav>
    )
}
