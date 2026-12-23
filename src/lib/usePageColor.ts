import {useLayoutEffect} from 'react'

/** Colours the whole page, with its header and footer. Without a colour, and afterwards, it is white. */
export function usePageColor(color?: string) {
    useLayoutEffect(() => {
        if (!color) return
        const {style} = document.documentElement
        style.setProperty('--page', color)
        return () => { style.removeProperty('--page') }
    }, [color])
}
