import type {ReactNode} from 'react'
import BarIcon from '../assets/bar.svg?react'

interface TitleProps {
    /** shown above the name of the day */
    planName?: string
    name: string
    /** the heading level of the name */
    Heading?: 'h1' | 'h2'
    info: string
    dayCount: number
    /** something to do with the plan, beside the day count */
    action?: ReactNode
}

export default function Title({planName, name, Heading = 'h1', info, dayCount, action}: TitleProps) {
    return (
        <div className="flex flex-col justify-between py-4 px-2 break-words">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center">
                <div className="col-start-2 flex justify-center">
                    <BarIcon className="w-5 mr-2 fill-(--color-primary)"/>
                    <p className="text-xs text-pink-700 capitalize">{dayCount} {dayCount === 1 ? 'day' : 'days'}{dayCount <= 7 && ' / week'}</p>
                </div>
                <div className="flex justify-end empty:hidden">{action}</div>
            </div>
            {planName && <p dir="auto" className="text-sm text-center text-gray-600">{planName}</p>}
            <Heading dir="auto" className="text-2xl font-medium text-center text-gray-900">{name}</Heading>
            <p dir="auto" className="text-sm text-center text-gray-600">{info}</p>
        </div>
    )
}
