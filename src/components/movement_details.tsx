import type {ReactNode} from 'react'
import {splitSteps} from '../lib/instructions.ts'
import {textDir} from '../lib/text_dir.ts'
import {useLibraryExercise} from '../lib/useLibraryExercise.ts'
import {useLibrarySteps} from '../lib/useLibrarySteps.ts'
import {isAllowedEmbed} from '../lib/video.ts'
import type {Exercise, Movement} from '../types/plan.ts'
import {ComboLabel, ComboNumber} from './combo.tsx'
import {Drawing, LibraryDrawing, Muscles} from './drawing.tsx'
import {exercisePicture, firstDrawn, hasPicture, sharedRepeat} from './picture_of.ts'
import Repeat from './repeat.tsx'
import VideoStill from './video_still.tsx'

/** Everything about a movement. The pictures of a combo come first, to see at once what it is made of. */
export default function MovementDetails({movement}: { movement: Movement }) {
    const {exercises} = movement
    const drawn = firstDrawn(movement)
    if (exercises.length === 1) {
        return (
            <article>
                <Picture libraryId={exercises[0].libraryId}/>
                <Details exercise={exercises[0]} repeat={exercises[0].repeat}/>
            </article>
        )
    }

    const shared = sharedRepeat(movement)
    const {name} = exercises[0]
    return (
        <>
            {exercises.some(hasPicture) && (
                <div dir={textDir(name)} className="page-bg grid grid-cols-2 items-end gap-x-4 gap-y-5 border-b-2 border-ink px-5 pt-5 pb-5 md:pt-2">
                    {exercises.map((exercise, i) => hasPicture(exercise) && (
                        <div key={exercise.id} className="flex flex-col items-center gap-3">
                            <ComboPicture exercise={exercise} opened={exercise === drawn}/>
                            <ComboNumber index={i} name={name}/>
                        </div>
                    ))}
                </div>
            )}
            <div dir={textDir(name)} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b-2 border-ink bg-white px-5 py-4 md:px-7">
                <ComboLabel/>
                {shared && <Repeat text={shared} large/>}
            </div>
            {exercises.map((exercise, i) => (
                <article key={exercise.id} className="border-ink not-last:border-b-2">
                    <Details
                        exercise={exercise}
                        repeat={shared === null ? exercise.repeat : ''}
                        number={<ComboNumber index={i} name={name}/>}
                    />
                </article>
            ))}
        </>
    )
}

/** The moving drawing on the page's colour */
function Picture({libraryId}: { libraryId: string | null }) {
    const entry = useLibraryExercise(libraryId)
    return entry && (
        <div className="page-bg border-b-2 border-ink px-5 pt-5 pb-5 md:pt-2">
            <Drawing entry={entry} moving className="opened-picture mx-auto h-[40dvh] min-h-60 w-full md:h-[46dvh]"/>
        </div>
    )
}

function ComboPicture({exercise, opened}: { exercise: Exercise, opened: boolean }) {
    const {libraryId, video} = exercisePicture(exercise)
    if (libraryId) {
        return <LibraryDrawing libraryId={libraryId} moving className={`h-[28dvh] min-h-44 w-full ${opened ? 'opened-picture' : ''}`}/>
    }
    return video && <VideoStill video={video} className="aspect-video w-full"/>
}

interface DetailsProps {
    exercise: Exercise
    /** empty if it is said for the whole combo */
    repeat: string
    number?: ReactNode
}

function Details({exercise, repeat, number}: DetailsProps) {
    const {name, libraryId, video} = exercise
    const entry = useLibraryExercise(libraryId)
    return (
        <div className="flex flex-col gap-4 bg-white p-5 md:p-7">
            <div dir={textDir(name)} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3">
                    {number}
                    <h2 dir="auto" className="min-w-0 text-xl leading-snug font-bold">{name}</h2>
                </div>
                {repeat && <Repeat text={repeat} large/>}
            </div>
            {entry && <Muscles entry={entry}/>}
            {video && isAllowedEmbed(video) && (
                <iframe
                    className="aspect-video w-full max-w-2xl rounded-2xl bg-ink"
                    src={video}
                    title={`${name} video`}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                />
            )}
            <Steps exercise={exercise}/>
        </div>
    )
}

/** The exercise's own instructions, or else those of the library */
function Steps({exercise: {libraryId, instructions}}: { exercise: Exercise }) {
    const own = splitSteps(instructions ?? '')
    const library = useLibrarySteps(own.length > 0 ? null : libraryId)
    const steps = own.length > 0 ? own : library

    if (steps.length === 0) return null
    if (steps.length === 1) return <p dir="auto" className="max-w-prose break-words">{steps[0]}</p>
    const dir = textDir(steps[0])
    return (
        <ol dir={dir} className={`max-w-prose space-y-2 ps-6 break-words ${dir === 'rtl' ? 'list-[persian]' : 'list-decimal'}`}>
            {steps.map((step, i) => <li key={i}>{step}</li>)}
        </ol>
    )
}
