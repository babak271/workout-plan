import {useEffect, useState} from 'react'
import classNames from 'classnames'
import {drawingUrls, type LibraryExercise, loadLibrary, muscleLabel} from '../lib/library.ts'

interface DrawingProps {
    libraryId: string
    large?: boolean
    /** makes the picture a button */
    onClick?: () => void
    buttonLabel?: string
}

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** A library exercise's drawing and muscles. Renders nothing until, or unless, the library has it. */
export function Drawing({libraryId, large = false, onClick, buttonLabel}: DrawingProps) {
    const [loaded, setLoaded] = useState<LibraryExercise>()
    const [tick, setTick] = useState(0)
    const entry = loaded?.id === libraryId ? loaded : undefined
    const animated = entry !== undefined && entry.svg.length > 1 && !prefersReducedMotion()

    useEffect(() => {
        let wanted = true
        loadLibrary().then(
            (all) => wanted && setLoaded(all.find((e) => e.id === libraryId)),
            () => {}, // the plan is still usable without pictures
        )
        return () => {
            wanted = false
        }
    }, [libraryId])

    useEffect(() => {
        if (!animated) return
        const timer = setInterval(() => setTick((t) => t + 1), 1000)
        return () => clearInterval(timer)
    }, [animated])

    if (!entry) return null

    // both frames stay in the page, so swapping them does not flicker
    const frames = animated ? drawingUrls(entry) : drawingUrls(entry).slice(0, 1)
    const active = tick % frames.length
    const muscles = new Set([...entry.primary, ...entry.secondary].map(muscleLabel))

    const picture = (
        <span className={classNames(
            'relative block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs',
            large ? 'h-[50vh] w-full' : 'h-35 w-35',
        )}>
            {frames.map((url, i) => (
                <img
                    key={url}
                    className={classNames('absolute inset-0 h-full w-full object-contain p-1', {'opacity-0': i !== active})}
                    src={url}
                    alt={entry.title}
                    aria-hidden={i !== active}
                    loading="lazy"
                />
            ))}
        </span>
    )

    return (
        <div className={classNames('flex shrink-0 flex-col gap-1', large ? 'w-full' : 'w-35')}>
            {onClick
                ? <button type="button" className="cursor-pointer" aria-label={buttonLabel} onClick={onClick}>{picture}</button>
                : picture}
            <ul className="flex flex-wrap gap-1">
                {[...muscles].map((muscle) => (
                    <li key={muscle} className="rounded bg-slate-100 px-1.5 text-xs text-gray-600">{muscle}</li>
                ))}
            </ul>
        </div>
    )
}
