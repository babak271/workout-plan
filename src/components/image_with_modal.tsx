import {useEffect, useState} from 'react'
import {loadSteps} from '../lib/library.ts'
import Dialog from './dialog.tsx'
import {Drawing} from './drawing.tsx'

interface ImageWithModalProps {
    libraryId: string
    name: string
}

/** The drawing on a card; tapping it shows it large, with its steps. */
function ImageWithModal({libraryId, name}: ImageWithModalProps) {
    const [isModalOpen, setIsModalOpen] = useState(false)

    return (
        <>
            <Drawing libraryId={libraryId} onClick={() => setIsModalOpen(true)} buttonLabel={`Show how to do ${name}`}/>
            {isModalOpen && (
                <Dialog title={name} onClose={() => setIsModalOpen(false)}>
                    <Drawing libraryId={libraryId} large/>
                    <Steps libraryId={libraryId}/>
                </Dialog>
            )}
        </>
    )
}

function Steps({libraryId}: { libraryId: string }) {
    const [steps, setSteps] = useState<string[]>([])

    useEffect(() => {
        loadSteps(libraryId).then(setSteps, () => {}) // the drawing is still worth showing
    }, [libraryId])

    return (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-800">
            {steps.map((step, i) => <li key={i}>{step}</li>)}
        </ol>
    )
}

export default ImageWithModal
