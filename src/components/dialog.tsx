import {type ReactNode, type RefObject, useEffect, useId, useRef} from 'react'
import {createPortal} from 'react-dom'
import classNames from 'classnames'
import {textDir} from '../lib/text_dir.ts'
import Icon from './icon.tsx'

/** Where the content is in a list, to go through it without closing */
interface Steps {
    index: number
    count: number
    onGo: (index: number) => void
}

interface DialogProps {
    title: string
    onClose: () => void
    /** gets the focus instead of the close button */
    initialFocus?: RefObject<HTMLElement | null>
    /** fills the screen and leaves showing the title to its content */
    page?: boolean
    /** for a page: puts the buttons in a bar at the bottom, in reach of a thumb */
    steps?: Steps
    /** what gets the focus afterwards, if not what had it before */
    returnFocus?: () => HTMLElement | null
    children: ReactNode
}

const CONTROLS = 'a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, iframe'

/** Covers the page. Closes on Escape and on a click outside, and gives the focus back. */
export default function Dialog({title, onClose, initialFocus, page = false, steps, returnFocus, children}: DialogProps) {
    const panel = useRef<HTMLDivElement>(null)
    const closeButton = useRef<HTMLButtonElement>(null)
    const titleId = useId()

    const close = useRef(onClose)
    useEffect(() => { close.current = onClose }, [onClose])
    const goBackTo = useRef(returnFocus)
    useEffect(() => { goBackTo.current = returnFocus }, [returnFocus])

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
            const target = goBackTo.current?.() ?? opener
            target?.focus()
        }
    }, [initialFocus])

    // at either end the button that was pressed is disabled, which takes the focus away
    useEffect(() => {
        const {activeElement} = document
        if (!panel.current?.contains(activeElement) || activeElement?.matches(':disabled')) closeButton.current?.focus()
    }, [steps?.index])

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
                className={classNames(
                    'max-h-full w-full cursor-auto bg-white break-words',
                    steps ? 'flex flex-col' : 'overflow-y-auto',
                    page ? 'h-full' : 'max-w-md rounded-2xl border-2 border-ink px-5 pb-5',
                )}
            >
                {steps ? <StepBar {...steps} title={title} closeButton={closeButton} onClose={onClose}/> : (
                    // the title's direction decides on which side the close button is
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
                )}
                {/* made anew for each step, so that it starts at the top */}
                {steps ? <div key={steps.index} className="min-h-0 flex-1 overflow-y-auto">{children}</div> : children}
                {/* keys pressed in a video do not come here, so this catches the focus when it leaves the last one */}
                <span tabIndex={0} onFocus={() => closeButton.current?.focus()}/>
            </div>
        </div>,
        document.body,
    )
}

/** First in the page's order, so that the focus starts on Close, but shown below the content */
function StepBar({index, count, onGo, title, closeButton, onClose}: Steps & {
    title: string
    closeButton: RefObject<HTMLButtonElement | null>
    onClose: () => void
}) {
    const button = 'flex min-h-13 cursor-pointer items-center justify-center gap-1 rounded-xl font-bold enabled:hover:bg-ink/10 disabled:cursor-default disabled:opacity-30'
    return (
        <div className="page-bg order-last grid shrink-0 grid-cols-[1fr_auto_1fr] gap-1.5 border-t-2 border-ink p-1.5">
            <p role="status" className="sr-only">{title}, {index + 1} of {count}</p>
            <button
                ref={closeButton}
                type="button"
                aria-label="Close"
                className={`${button} order-2 border-2 border-ink px-4`}
                onClick={onClose}
            >
                <Icon name="close"/>
                {count > 1 && <span>{index + 1}/{count}</span>}
            </button>
            <button type="button" disabled={index === 0} className={`${button} order-1`} onClick={() => onGo(index - 1)}>
                <Icon name="left"/>
                Previous
            </button>
            <button type="button" disabled={index === count - 1} className={`${button} order-3`} onClick={() => onGo(index + 1)}>
                Next
                <Icon name="right"/>
            </button>
        </div>
    )
}
