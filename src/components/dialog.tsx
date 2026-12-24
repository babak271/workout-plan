import {type ReactNode, type RefObject, useEffect, useId, useRef} from 'react'
import {createPortal} from 'react-dom'
import classNames from 'classnames'
import {textDir} from '../lib/text_dir.ts'
import Icon from './icon.tsx'

interface DialogProps {
    title: string
    onClose: () => void
    /** gets the focus instead of the close button */
    initialFocus?: RefObject<HTMLElement | null>
    /** fills the screen and leaves showing the title to its content */
    page?: boolean
    children: ReactNode
}

const CONTROLS = 'a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, iframe'

/** Covers the page. Closes on Escape and on a click outside, and gives the focus back. */
export default function Dialog({title, onClose, initialFocus, page = false, children}: DialogProps) {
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
            className={classNames('fixed inset-0 z-60 flex cursor-pointer items-center justify-center bg-ink/70', {'p-4': !page})}
            onClick={(event) => event.target === event.currentTarget && onClose()}
        >
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label={page ? title : undefined}
                aria-labelledby={page ? undefined : titleId}
                className={classNames('max-h-full w-full cursor-auto overflow-y-auto break-words', page ? 'h-full bg-white' : 'max-w-md rounded-2xl border-2 border-ink bg-white px-5 pb-5')}
            >
                {/* the title's direction decides on which side the close button is */}
                <div dir={textDir(title)} className={classNames('sticky top-0 z-10 flex items-center justify-between gap-3 py-3', page ? 'page-bg px-5' : 'bg-white')}>
                    {!page && <h2 id={titleId} dir="auto" className="min-w-0 text-xl leading-tight font-bold">{title}</h2>}
                    <button
                        ref={closeButton}
                        type="button"
                        aria-label="Close"
                        className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-ink hover:bg-ink/10"
                        onClick={onClose}
                    >
                        <Icon name="close"/>
                    </button>
                </div>
                {children}
                {/* keys pressed in a video do not come here, so this catches the focus when it leaves the last one */}
                <span tabIndex={0} onFocus={() => closeButton.current?.focus()}/>
            </div>
        </div>,
        document.body,
    )
}
