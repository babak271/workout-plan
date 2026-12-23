import {useEffect, useState} from 'react'
import classNames from 'classnames'
import {drawingUrls, type LibraryExercise, muscleLabel} from '../lib/library.ts'
import {prefersReducedMotion} from '../lib/reduced_motion.ts'
import {useLibraryExercise} from '../lib/useLibraryExercise.ts'

interface DrawingProps {
    entry: LibraryExercise
    /** changes between its positions every second */
    moving?: boolean
    /** beside the name of the exercise it says nothing new */
    decorative?: boolean
    className: string
}

/** A library exercise's drawing. Only its lines show, on whatever is behind it. */
export function Drawing({entry, moving = false, decorative = false, className}: DrawingProps) {
    const [tick, setTick] = useState(0)
    const animated = moving && entry.svg.length > 1 && !prefersReducedMotion()

    useEffect(() => {
        if (!animated) return
        const timer = setInterval(() => setTick((t) => t + 1), 1000)
        return () => clearInterval(timer)
    }, [animated])

    // both frames stay in the page, so swapping them does not flicker
    const frames = animated ? drawingUrls(entry) : drawingUrls(entry).slice(0, 1)
    const active = tick % frames.length

    return (
        <span className={classNames('relative block shrink-0 mix-blend-multiply', className)}>
            {frames.map((url, i) => (
                <img
                    key={url}
                    className={classNames('absolute inset-0 h-full w-full object-contain', {'opacity-0': i !== active})}
                    src={url}
                    alt={decorative ? '' : entry.title}
                    aria-hidden={i !== active}
                    loading="lazy"
                />
            ))}
        </span>
    )
}

/** The drawing with this ID, once the library is there */
export function LibraryDrawing({libraryId, ...props}: { libraryId: string } & Omit<DrawingProps, 'entry'>) {
    const entry = useLibraryExercise(libraryId)
    return entry && <Drawing entry={entry} {...props}/>
}

export function Muscles({entry}: { entry: LibraryExercise }) {
    const muscles = new Set([...entry.primary, ...entry.secondary].map(muscleLabel))
    return (
        <ul className="flex flex-wrap gap-2">
            {[...muscles].map((muscle) => (
                <li key={muscle} className="rounded-full border-2 border-ink px-3 py-0.5 text-sm font-semibold">{muscle}</li>
            ))}
        </ul>
    )
}
