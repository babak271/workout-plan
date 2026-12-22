import {type ReactNode, type RefObject, useEffect, useId, useRef} from 'react'
import {createPortal} from 'react-dom'
import classNames from 'classnames'
import closeSvg from '../assets/close.svg'

interface DialogProps {
    title: string
    onClose: () => void
    /** gets the focus instead of the close button */
    initialFocus?: RefObject<HTMLElement | null>
    /** as high as the screen, so that it does not jump when its content changes */
    tall?: boolean
    children: ReactNode
}

const CONTROLS = 'a[href], button:enabled, input:enabled, select:enabled, textarea:enabled'

/** Covers the page. Closes on Escape and on a click outside, and gives the focus back. */
export default function Dialog({title, onClose, initialFocus, tall = false, children}: DialogProps) {
    const panel = useRef<HTMLDivElement>(null)
    const closeButton = useRef<HTMLButtonElement>(null)
    const titleId = useId()

    const close = useRef(onClose)
    useEffect(() => { close.current = onClose }, [onClose])

    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close.current()
            if (event.key !== 'Tab' || !panel.current) return
            // keep the focus inside
            const controls = [...panel.current.querySelectorAll<HTMLElement>(CONTROLS)]
            const outside = !panel.current.contains(document.activeElement)
            const [first, last] = [controls[0], controls[controls.length - 1]]
            const [edge, next] = event.shiftKey ? [first, last] : [last, first]
            if (outside || document.activeElement === edge) {
                event.preventDefault()
                next.focus()
            }
        }
        document.addEventListener('keydown', handleKey)
        document.body.classList.add('overflow-hidden')
        ;(initialFocus?.current ?? closeButton.current)?.focus()
        return () => {
            document.removeEventListener('keydown', handleKey)
            document.body.classList.remove('overflow-hidden')
            opener?.focus()
        }
    }, [initialFocus])

    // in the body, so that the footer and day tabs cannot cover it
    return createPortal(
        <div
            className="fixed inset-0 z-60 flex cursor-pointer items-center justify-center bg-black/80 p-4"
            onClick={(event) => event.target === event.currentTarget && onClose()}
        >
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={classNames(
                    'max-h-full w-full max-w-md cursor-auto overflow-y-auto rounded-xl bg-white p-4 break-words',
                    {'h-full': tall},
                )}
            >
                <button
                    ref={closeButton}
                    type="button"
                    aria-label="Close"
                    className="sticky top-0 z-10 float-right ml-2 flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white"
                    onClick={onClose}
                >
                    <img src={closeSvg} alt="" className="h-6 w-6"/>
                </button>
                <h2 id={titleId} dir="auto" className="min-h-11 py-2 text-lg">{title}</h2>
                <div className="clear-both pt-2">{children}</div>
            </div>
        </div>,
        document.body,
    )
}
