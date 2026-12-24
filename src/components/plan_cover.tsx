import type {CSSProperties, ReactNode} from 'react'
import classNames from 'classnames'
import {dayColor, planColor} from '../lib/colors.ts'
import {toHash} from '../lib/route.ts'
import {textDir} from '../lib/text_dir.ts'
import type {Plan} from '../types/plan.ts'
import {LibraryDrawing} from './drawing.tsx'

/** A plan in a list, as a cover that opens it. `action` is one or two buttons on it. */
export default function PlanCover({plan, action}: { plan: Plan, action: ReactNode }) {
    const {id, name, description, days} = plan
    const libraryId = days.flatMap(({movements}) => movements).flatMap(({exercises}) => exercises)
        .find((exercise) => exercise.libraryId)?.libraryId
    return (
        <li
            dir={textDir(name)}
            className="card-bg relative flex min-h-54 rounded-2xl border-2 border-ink xl:min-h-72"
            style={{'--page': planColor(id)} as CSSProperties}
        >
            {/* the link is as large as the cover */}
            <a
                href={toHash({page: 'plan', id})}
                className="flex min-w-0 flex-1 flex-col justify-between gap-6 p-4.5 break-words rounded-2xl after:absolute after:inset-0"
            >
                <span className={classNames('flex flex-col gap-2', libraryId ? 'w-[58%]' : 'w-full')}>
                    <span dir="auto" className={`display block ${name.length <= 24 ? 'text-[1.75rem]' : 'text-[1.25rem]'}`}>{name}</span>
                    <span dir="auto" className="block text-[0.9375rem] leading-snug empty:hidden">{description}</span>
                </span>
                <span className="flex flex-col gap-1.5 pe-24">
                    <span className="flex flex-wrap gap-1.5">
                        {days.map((day, index) => (
                            <span key={day.id} className="h-4 w-4 rounded-full border-2 border-ink" style={{backgroundColor: dayColor(index)}}/>
                        ))}
                    </span>
                    <span dir="ltr" className="self-start text-[0.9375rem] font-semibold">
                        {days.length} {days.length === 1 ? 'day' : 'days'}
                    </span>
                </span>
            </a>
            {libraryId && (
                <span className="pointer-events-none absolute inset-y-4 end-3 w-[36%]">
                    <LibraryDrawing libraryId={libraryId} decorative className="h-full w-full"/>
                </span>
            )}
            <div className="absolute end-2.5 bottom-2.5 flex gap-1.5">{action}</div>
        </li>
    )
}
