import classNames from 'classnames'
import type {Day} from '../types/plan.ts'

interface DayButtonsProps {
    days: Day[]
    currentDayId: string
    onSelect: (dayId: string) => void
}

export default function DayButtons({days, currentDayId, onSelect}: DayButtonsProps) {
    return (
        <div className="flex sticky top-0 space-x-2 mb-2 py-3 px-2 overflow-x-auto bg-white/95 shadow-sm z-9">
            {days.map((day) => (
                <button
                    key={day.id}
                    type="button"
                    dir="auto"
                    aria-pressed={day.id === currentDayId}
                    className={classNames(
                        'min-h-11 grow shrink-0 basis-20 truncate rounded-xl px-2 py-2 text-sm border border-b border-slate-200',
                        day.id === currentDayId ? 'bg-pink-600 text-white' : 'bg-white text-black-800',
                    )}
                    onClick={() => onSelect(day.id)}
                >
                    {day.name}
                </button>
            ))}
        </div>
    )
}
