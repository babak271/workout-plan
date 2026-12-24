import {type ReactNode, useId} from 'react'
import {useLayout} from '../lib/useLayout.ts'
import Icon from './icon.tsx'

interface FoldProps {
    /** what is inside */
    label: string
    /** shown while it is closed */
    summary?: string
    open: boolean
    onToggle: (open: boolean) => void
    children: ReactNode
}

/** Fields that are seldom needed. On a phone they fold into one line; on wider screens they always show. */
export default function Fold({label, summary, open, onToggle, children}: FoldProps) {
    const contentId = useId()
    if (useLayout() !== 'phone') return children
    return (
        <>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={open ? contentId : undefined}
                className="flex min-h-13 w-full cursor-pointer items-center justify-between gap-3 px-5 py-2 text-start focus-visible:-outline-offset-4"
                onClick={() => onToggle(!open)}
            >
                <span className="min-w-0">
                    <span className="block text-sm font-semibold">{label}</span>
                    {!open && summary && <bdi className="block truncate text-[1.0625rem]">{summary}</bdi>}
                </span>
                <Icon name="unfold" className={`h-5 w-5 ${open ? 'rotate-180' : ''}`}/>
            </button>
            {open && <div id={contentId}>{children}</div>}
        </>
    )
}
