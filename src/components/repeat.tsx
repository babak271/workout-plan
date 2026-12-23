import classNames from 'classnames'
import {splitRepeat} from '../lib/repeat.ts'

/** the longest text, and the size up to there: in a list, and in an open exercise */
const SIZES = [
    [6, 'text-[2.125rem]', 'text-[3.625rem]'],
    [10, 'text-[1.75rem]', 'text-[2.75rem]'],
    [18, 'text-[1.375rem]', 'text-[1.875rem]'],
    [Infinity, 'text-lg', 'text-xl'],
] as const

/** Sets and reps, as large as their length allows */
export default function Repeat({text, large = false}: { text: string, large?: boolean }) {
    const {main, note} = splitRepeat(text)
    const [, small, big] = SIZES.find(([length]) => main.length <= length)!
    return (
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
            <span dir="auto" className={classNames('display min-w-0', large ? big : small)}>{main}</span>
            {note && <span dir="auto" className="min-w-0 text-[0.9375rem]">{note}</span>}
        </p>
    )
}
