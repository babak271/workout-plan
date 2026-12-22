import BarIcon from '../assets/bar.svg?react'

interface TitleProps {
    name: string
    info: string
    dayCount: number
}

export default function Title({name, info, dayCount}: TitleProps) {
    return (
        <div className="flex flex-col justify-between py-4 px-2 break-words">
            <div className="flex justify-center">
                <BarIcon className="w-5 mr-2 fill-(--color-primary)"/>
                <p className="text-xs text-pink-700 capitalize">{dayCount} {dayCount === 1 ? 'day' : 'days'} / week</p>
            </div>
            <h1 dir="auto" className="text-2xl font-medium text-center text-gray-900">{name}</h1>
            <p dir="auto" className="text-sm text-center text-gray-600">{info}</p>
        </div>
    )
}
