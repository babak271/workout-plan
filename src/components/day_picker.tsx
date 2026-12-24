import {type ReactNode, useEffect, useRef} from 'react'
import {createPortal} from 'react-dom'
import classNames from 'classnames'
import {dayColor} from '../lib/colors.ts'
import {dayTitle} from '../lib/draft.ts'
import {textDir} from '../lib/text_dir.ts'
import type {Day} from '../types/plan.ts'
import {useSidebarSlot} from './sidebar_slot.ts'

interface DayPickerProps {
    days: Day[]
    currentDayId: string
    onSelect: (dayId: string) => void
    /** the heading for the day, which short plans have on the same line */
    title: ReactNode
    /** the element ID of a day's button */
    buttonId?: (dayId: string) => string
    /** the numbers stay in view while scrolling */
    sticky?: boolean
}

/** The title with a number for each day, which stay in view, or the names of the days in the sidebar */
export default function DayPicker({days, currentDayId, onSelect, title, buttonId, sticky = true}: DayPickerProps) {
    const slot = useSidebarSlot()
    const strip = useRef<HTMLDivElement>(null)

    // the numbers of a long plan scroll sideways, and the day may be chosen without them
    useEffect(() => {
        const current = strip.current?.querySelector('[aria-pressed="true"]')?.getBoundingClientRect()
        if (!strip.current || !current) return
        const {left, right} = strip.current.getBoundingClientRect()
        if (current.left < left) strip.current.scrollLeft -= left - current.left + 20
        else if (current.right > right) strip.current.scrollLeft += current.right - right + 20
    }, [currentDayId])

    const button = (day: Day, index: number) => ({
        key: day.id,
        id: buttonId?.(day.id),
        type: 'button' as const,
        'aria-pressed': day.id === currentDayId,
        onClick: () => onSelect(day.id),
        name: dayTitle(day, index),
    })

    if (slot) {
        return (
            <>
                <div className="px-5 pt-6 pb-3">{title}</div>
                {createPortal(days.map((day, index) => {
                    const {key, name, ...props} = button(day, index)
                    const current = day.id === currentDayId
                    return (
                        <button
                            key={key}
                            {...props}
                            className={classNames(
                                'flex mx-3 min-h-13 w-[calc(100%-24px)] cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-start text-lg leading-tight focus-visible:-outline-offset-4',
                                current ? 'bg-ink font-extrabold text-white focus-visible:outline-white' : 'font-medium hover:bg-white/50',
                            )}
                        >
                            <span
                                className={`h-4.5 w-4.5 shrink-0 rounded-full border-2 ${current ? 'border-white' : 'border-ink'}`}
                                style={{backgroundColor: dayColor(index)}}
                            />
                            <bdi className="min-w-0 break-words">{name}</bdi>
                        </button>
                    )
                }), slot)}
            </>
        )
    }

    // for all days alike, so that the numbers stay where they are
    const dir = textDir(days[0].name)
    const number = (index: number) => (index + 1).toLocaleString(dir === 'rtl' ? 'fa' : 'en')
    const numbers = days.map((day, index) => {
        const {key, name, ...props} = button(day, index)
        const current = day.id === currentDayId
        return (
            <button
                key={key}
                {...props}
                aria-label={name}
                className={classNames(
                    'h-12 w-12 shrink-0 cursor-pointer rounded-full border-2 border-ink text-lg font-extrabold',
                    {'text-white': current},
                )}
                style={{backgroundColor: current ? 'var(--color-ink)' : dayColor(index)}}
            >
                {number(index)}
            </button>
        )
    })

    // names of any length get a line of their own, for all days alike, so that the numbers do not jump
    const oneLine = days.length <= 3 && days.every((day, index) => dayTitle(day, index).length <= 6)
    if (oneLine) {
        return (
            <div dir={dir} className={classNames('page-bg flex items-center justify-between gap-3 px-5 py-2', {'sticky top-0 z-9': sticky})}>
                {title}
                <div className="flex gap-2">{numbers}</div>
            </div>
        )
    }
    return (
        <>
            <div className="px-5 pt-2">{title}</div>
            {/* the padding is room for the focus ring, which scrolling cuts off */}
            <div ref={strip} dir={dir} className={classNames('page-bg flex gap-2 overflow-x-auto px-5 py-2.5', {'sticky top-0 z-9': sticky})}>{numbers}</div>
        </>
    )
}
