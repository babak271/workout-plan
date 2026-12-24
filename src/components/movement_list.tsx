import type {MouseEvent} from 'react'
import classNames from 'classnames'
import {textDir} from '../lib/text_dir.ts'
import type {Exercise, Movement} from '../types/plan.ts'
import {ComboLabel, ComboNumber} from './combo.tsx'
import {LibraryDrawing} from './drawing.tsx'
import {focusIds} from './focus.ts'
import MovementName from './movement_name.tsx'
import {exercisePicture, sharedRepeat} from './picture_of.ts'
import Repeat from './repeat.tsx'
import VideoStill from './video_still.tsx'

interface MovementListProps {
    /** each with an exercise */
    movements: Movement[]
    /** the one that is open beside the list */
    selectedId?: string
    /** `picture` is the drawing in the row */
    onOpen: (movementId: string, picture: HTMLElement | null) => void
}

/** A day's movements, one row each */
export default function MovementList({movements, selectedId, onOpen}: MovementListProps) {
    if (movements.length === 0) return <p className="px-5 py-6">No exercises yet</p>
    return (
        <ul className="flex flex-col gap-2 px-3 pb-3 md:gap-2.5">
            {movements.map((movement) => (
                <Row key={movement.id} movement={movement} selected={movement.id === selectedId} onOpen={(picture) => onOpen(movement.id, picture)}/>
            ))}
        </ul>
    )
}

const COVER = 'cursor-pointer outline-none focus-visible:outline-ink'

function Row({movement, selected, onOpen}: { movement: Movement, selected: boolean, onOpen: (picture: HTMLElement | null) => void }) {
    const {exercises} = movement
    const combo = exercises.length > 1
    const [first] = exercises
    const button = {
        id: focusIds.row(movement.id),
        type: 'button' as const,
        dir: 'auto',
        'aria-current': selected || undefined,
        onClick: (event: MouseEvent<HTMLElement>) =>
            onOpen(event.currentTarget.closest('li')!.querySelector<HTMLElement>('.row-picture')),
    }
    return (
        <li
            dir={textDir(first.name)}
            className={classNames('relative rounded-2xl border-2 border-ink px-3.5 py-2 md:py-3', selected ? 'bg-white' : 'card-bg hover:bg-white/50')}
        >
            {combo ? (
                <>
                    <h2>
                        {/* over the whole row, whose lines show the names */}
                        <button {...button} className={`${COVER} absolute inset-0 z-1 w-full rounded-2xl focus-visible:outline-3 focus-visible:-outline-offset-5`}>
                            <span className="sr-only"><MovementName exercises={exercises}/></span>
                        </button>
                    </h2>
                    <ComboLines movement={movement}/>
                </>
            ) : (
                <div className="flex min-h-12 items-center justify-between gap-4">
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1 break-words">
                        <h2 className="w-full text-[1.0625rem] leading-snug font-semibold">
                            {/* the button is as large as the row */}
                            <button
                                {...button}
                                className={`${COVER} w-full text-start after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-3 focus-visible:after:-outline-offset-5 focus-visible:after:outline-ink`}
                            >
                                {first.name}
                            </button>
                        </h2>
                        {first.repeat && <Repeat text={first.repeat}/>}
                    </div>
                    <Picture exercise={first}/>
                </div>
            )}
        </li>
    )
}

/** The exercises of a combo in the order to do them, each with its own picture */
function ComboLines({movement}: { movement: Movement }) {
    const {exercises} = movement
    const shared = sharedRepeat(movement)
    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <ComboLabel/>
                {shared && <Repeat text={shared}/>}
            </div>
            {exercises.map((exercise, i) => (
                <div key={exercise.id} data-exercise className="flex min-h-10 items-center gap-3">
                    <ComboNumber index={i} name={exercises[0].name}/>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 break-words">
                        <p dir="auto" className="text-[1.0625rem] leading-snug font-semibold">{exercise.name}</p>
                        {shared === null && exercise.repeat && <Repeat text={exercise.repeat}/>}
                    </div>
                    <Picture exercise={exercise}/>
                </div>
            ))}
        </div>
    )
}

function Picture({exercise}: { exercise: Exercise }) {
    const {libraryId, video} = exercisePicture(exercise)
    if (libraryId) return <LibraryDrawing libraryId={libraryId} decorative className="row-picture h-20 w-20 md:h-28 md:w-26"/>
    return video && <VideoStill video={video} className="h-14 w-20 md:h-18 md:w-26"/>
}
