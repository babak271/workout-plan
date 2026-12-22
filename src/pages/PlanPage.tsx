import {useState} from 'react'
import DayButtons from '../components/day_buttons.tsx'
import ListItems from '../components/list_items.tsx'
import Title from '../components/title.tsx'
import type {PlanContent} from '../types/plan.ts'

/** A plan to follow, one day at a time */
export function PlanView({content}: { content: PlanContent }) {
    const [dayId, setDayId] = useState<string>()
    // the first day, also when the chosen one is gone
    const day = content.days.find((d) => d.id === dayId) ?? content.days[0]

    return (
        <div className="bg-slate-50">
            {day ? (
                <>
                    <Title name={day.name} info={day.info} dayCount={content.days.length}/>
                    <DayButtons days={content.days} currentDayId={day.id} onSelect={setDayId}/>
                    <ListItems movements={day.movements}/>
                </>
            ) : (
                <p className="py-8 text-center text-sm text-gray-600">This plan has no days yet</p>
            )}
        </div>
    )
}
