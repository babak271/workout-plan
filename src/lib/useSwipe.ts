import {type TouchEvent, useRef} from 'react'

/** Swipes that start this close to the side of the screen are the phone's own, to go back */
const EDGE = 24
const DISTANCE = 60

/** Handlers for an element that is swiped sideways. Scrolling and zooming are left alone. */
export function useSwipe(onSwipe: (to: 'left' | 'right') => void) {
    const start = useRef<{ x: number, y: number } | null>(null)
    return {
        onTouchStart: ({touches}: TouchEvent) => {
            const {clientX: x, clientY: y} = touches[0]
            const zoomed = (window.visualViewport?.scale ?? 1) > 1.01
            const usable = touches.length === 1 && !zoomed && x > EDGE && x < window.innerWidth - EDGE
            start.current = usable ? {x, y} : null
        },
        onTouchEnd: ({changedTouches}: TouchEvent) => {
            if (!start.current) return
            const dx = changedTouches[0].clientX - start.current.x
            const dy = changedTouches[0].clientY - start.current.y
            start.current = null
            if (Math.abs(dx) >= DISTANCE && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? 'left' : 'right')
        },
        onTouchCancel: () => { start.current = null },
    }
}
