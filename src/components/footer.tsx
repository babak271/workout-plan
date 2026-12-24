import classNames from 'classnames'
import {toHash} from '../lib/route.ts'
import Icon from './icon.tsx'
import {usePages} from './pages.ts'

/** `homePlanId` is the plan that the home page shows. */
export default function Footer({homePlanId}: { homePlanId: string }) {
    const {pages, onAbout} = usePages(homePlanId)

    return (
        <>
            {/* the room that the fixed bar covers, with the About link above it */}
            <div className="flex h-32 items-start px-5 pt-2">
                <a
                    href={toHash({page: 'about'})}
                    aria-current={onAbout ? 'page' : undefined}
                    className="flex min-h-11 min-w-11 items-center text-sm font-semibold underline"
                >
                    About
                </a>
            </div>
            <footer className="page-bg fixed bottom-0 left-0 z-50 flex h-16.5 w-full border-t-2 border-ink">
                {pages.map(({label, icon, current, onClick}) => (
                    <button
                        key={label}
                        type="button"
                        aria-current={current ? 'page' : undefined}
                        disabled={!onClick}
                        className={classNames(
                            'm-1.5 flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[0.8125rem] focus-visible:-outline-offset-4 disabled:cursor-default disabled:opacity-50',
                            current ? 'bg-ink font-bold text-white focus-visible:outline-white' : 'font-medium enabled:hover:bg-white/50',
                        )}
                        onClick={onClick}
                    >
                        <Icon name={icon}/>
                        {label}
                    </button>
                ))}
            </footer>
        </>
    )
}
