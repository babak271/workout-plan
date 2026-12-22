import {Fragment} from 'react'
import ImageWithModal from './image_with_modal.tsx'
import type {Exercise, Movement} from '../types/plan.ts'
import {isAllowedEmbed} from '../lib/video.ts'

/** A day's movements as cards. A movement without exercises has no card. */
export default function ListItems({movements}: { movements: Movement[] }) {
    const shown = movements.filter((movement) => movement.exercises.length > 0)

    if (shown.length === 0) {
        return <p className="py-8 text-center text-sm text-gray-600">No exercises yet</p>
    }

    return (
        <div className="flex flex-col justify-center px-2">
            {shown.map(({id, exercises}, k) => (
                <div key={id} className="border border-1 border-slate-100 shadow-sm shadow-slate-200 bg-white rounded-xl p-4 mb-3 break-words">
                    <p className="text-xs text-sky-600">
                        Movement {k + 1}
                        {exercises.length > 1 && (
                            <span className="ml-4 px-2 py-1 text-xs rounded text-gray-700/60 border border-b border-gray-400/50">
                                Combo
                            </span>
                        )}
                    </p>
                    <MovementName exercises={exercises}/>
                    {exercises.map((exercise) => exercise.repeat && (
                        <p key={exercise.id} dir="auto" className="text-sm text-gray-800">{exercise.repeat}</p>
                    ))}
                    <div className="flex space-x-4 overflow-x-auto my-3 empty:hidden">
                        {exercises.map(({id, libraryId, name}) => libraryId && (
                            <ImageWithModal key={id} libraryId={libraryId} name={name}/>
                        ))}
                    </div>
                    <div className="mt-3 flex flex-col items-start gap-3 empty:hidden">
                        {exercises.map(({id, name, video}) => video && isAllowedEmbed(video) && (
                            <iframe key={id} className="border border-b border-slate-200 rounded-xl h-30 w-50" src={video} title={`${name} video`} loading="lazy" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen></iframe>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    )
}

function MovementName({exercises}: { exercises: Exercise[] }) {
    return (
        <h2 dir="auto" className="text-lg py-1">
            {exercises.length === 1
                ? exercises[0].name
                // each name keeps its own direction, so Persian and English mix readably
                : exercises.map((exercise, i) => (
                    <Fragment key={exercise.id}>
                        {i > 0 && ' & '}
                        <span dir="auto">{exercise.name}</span>
                    </Fragment>
                ))}
        </h2>
    )
}
