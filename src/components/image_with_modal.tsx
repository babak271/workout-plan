import {useCallback, useEffect, useId, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import closeSvg from '../assets/close.svg'
import {loadSteps} from '../lib/library.ts'
import {Drawing} from './drawing.tsx'

interface ImageWithModalProps {
    libraryId: string
    name: string
}

/** The drawing on a card; tapping it shows it large, with its steps. */
function ImageWithModal({libraryId, name}: ImageWithModalProps) {
    const [isModalOpen, setIsModalOpen] = useState(false)
    const closeModal = useCallback(() => setIsModalOpen(false), [])

    return (
        <>
            <Drawing libraryId={libraryId} onClick={() => setIsModalOpen(true)} buttonLabel={`Show how to do ${name}`}/>
            {isModalOpen && <ExerciseDialog libraryId={libraryId} name={name} onClose={closeModal}/>}
        </>
    )
}

function ExerciseDialog({libraryId, name, onClose}: ImageWithModalProps & { onClose: () => void }) {
    const [steps, setSteps] = useState<string[]>([])
    const closeButton = useRef<HTMLButtonElement>(null)
    const titleId = useId()

    useEffect(() => {
        loadSteps(libraryId).then(setSteps, () => {}) // the drawing is still worth showing
    }, [libraryId])

    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
            // the close button is the only control, so focus stays on it
            if (event.key === 'Tab') {
                event.preventDefault()
                closeButton.current?.focus()
            }
        }
        document.addEventListener('keydown', handleKey)
        document.body.classList.add('overflow-hidden')
        closeButton.current?.focus()
        return () => {
            document.removeEventListener('keydown', handleKey)
            document.body.classList.remove('overflow-hidden')
            opener?.focus()
        }
    }, [onClose])

    // in the body, so that the footer and day tabs cannot cover it
    return createPortal(
        <div
            className="fixed inset-0 z-60 flex cursor-pointer items-center justify-center bg-black/80 p-4"
            onClick={(event) => event.target === event.currentTarget && onClose()}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="max-h-full w-full max-w-md cursor-auto overflow-y-auto rounded-xl bg-white p-4"
            >
                <button
                    ref={closeButton}
                    type="button"
                    aria-label="Close"
                    className="sticky top-0 z-10 float-right ml-2 h-10 w-10 cursor-pointer rounded-xl border border-slate-200 bg-white"
                    onClick={onClose}
                >
                    <img src={closeSvg} alt=""/>
                </button>
                <h2 id={titleId} dir="auto" className="min-h-10 py-1 text-lg">{name}</h2>
                <div className="clear-both pt-2">
                    <Drawing libraryId={libraryId} large/>
                </div>
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-800">
                    {steps.map((step, i) => <li key={i}>{step}</li>)}
                </ol>
            </div>
        </div>,
        document.body,
    )
}

export default ImageWithModal
