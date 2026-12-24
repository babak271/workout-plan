import {flushSync} from 'react-dom'
import {prefersReducedMotion} from './reduced_motion.ts'

/**
 * Makes a change that the browser animates, if it can and may. How is in index.scss, for each `kind`.
 * `from` is the picture that grows into the one with the class "opened-picture".
 */
export function withTransition(kind: 'day' | 'day-back' | 'open', change: () => void, from?: HTMLElement | null) {
    if (!document.startViewTransition || prefersReducedMotion()) return change()

    const {dataset} = document.documentElement
    dataset.transition = kind
    // only one element at a time may have the name
    from?.style.setProperty('view-transition-name', 'picture')
    const transition = document.startViewTransition(async () => {
        from?.style.removeProperty('view-transition-name')
        flushSync(change)
        // the library is loaded, but the drawing only comes with the next render
        if (from) await new Promise((resolve) => setTimeout(resolve, 30))
    })
    const done = () => { delete dataset.transition }
    transition.ready.catch(() => {}) // skipped, for example in a hidden tab; the change is still made
    transition.finished.then(done, done)
}
