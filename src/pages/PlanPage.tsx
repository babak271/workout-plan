import {type ReactNode, useEffect, useState} from 'react'
import classNames from 'classnames'
import Button from '../components/button.tsx'
import DayPicker from '../components/day_picker.tsx'
import Dialog from '../components/dialog.tsx'
import {focusIds} from '../components/focus.ts'
import MovementDetails from '../components/movement_details.tsx'
import MovementList from '../components/movement_list.tsx'
import {ErrorWithRetry, PlanNotice, SignInNotice, Waiting} from '../components/notices.tsx'
import ShareDialog from '../components/share_dialog.tsx'
import {hasPicture} from '../components/picture_of.ts'
import {errorMessage} from '../firebase/errors.ts'
import {useSession} from '../firebase/session.tsx'
import {usePlan} from '../firebase/usePlan.ts'
import {dayColor} from '../lib/colors.ts'
import {keepDrawings} from '../lib/keep_drawings.ts'
import {lastDayId, rememberDay} from '../lib/last_day.ts'
import {lastPlanId} from '../lib/last_plan.ts'
import {textDir} from '../lib/text_dir.ts'
import {withTransition} from '../lib/transition.ts'
import {useLayout} from '../lib/useLayout.ts'
import {useOpenMovement} from '../lib/useOpenMovement.ts'
import {usePageColor} from '../lib/usePageColor.ts'
import {useRoute} from '../lib/useRoute.ts'
import {useSwipe} from '../lib/useSwipe.ts'
import {useWakeLock} from '../lib/useWakeLock.ts'
import {starter} from '../starter.ts'
import type {Day, Movement, Plan, PlanContent} from '../types/plan.ts'

/** A stored plan */
export function PlanPage({id}: { id: string }) {
    const load = usePlan(id)
    return load.state === 'done' && load.value
        ? <SavedPlan plan={load.value}/>
        : <PlanNotice title="Plan" load={load}/>
}

/**
 * The plan last opened on this device. Until that is there, or if it cannot be had, the starter,
 * which waits for nothing. `onShow` tells which one it is.
 */
export function HomePage({onShow}: { onShow: (planId: string) => void }) {
    const {status} = useSession()
    const {go} = useRoute()
    const [lastId] = useState(lastPlanId)
    const load = usePlan(lastId)
    const plan = load.state === 'done' ? load.value : null
    const shownId = plan?.id ?? 'starter'

    useEffect(() => onShow(shownId), [onShow, shownId])

    if (plan) return <SavedPlan plan={plan}/>
    const signIn = status !== 'signedIn' && (
        <SignInNotice
            label="Sign in to make your own"
            needed={lastId !== null}
            onSignedIn={() => go({page: 'plans'})}
        />
    )
    return (
        <>
            {lastId === null ? null
                : status === 'loading' || (status === 'signedIn' && load.state === 'loading')
                ? <Waiting>Opening your last plan…</Waiting>
                : signIn || (load.state === 'failed' && (
                    <ErrorWithRetry message={errorMessage(load.error)} onRetry={load.retry}/>
                ))}
            <PlanView content={starter} place="starter" showName/>
            {lastId === null && signIn}
        </>
    )
}

function SavedPlan({plan}: { plan: Plan }) {
    const {status} = useSession()
    const [sharing, setSharing] = useState(false)
    useEffect(() => { void keepDrawings(plan) }, [plan])
    return (
        <>
            <PlanView content={plan} place={plan.id} showName action={<Button disabled={status !== 'signedIn'} onClick={() => setSharing(true)}>Share</Button>}/>
            {sharing && <ShareDialog planId={plan.id} onClose={() => setSharing(false)}/>}
        </>
    )
}

interface PlanViewProps {
    content: PlanContent
    /** where its day is remembered, see lib/last_day.ts; without one it is not */
    place?: string
    /** for a page that does not name the plan itself */
    showName?: boolean
    /** a button for the whole plan */
    action?: ReactNode
    /** 'h2' on a page that has a main heading of its own */
    dayHeading?: 'h1' | 'h2'
}

/** A plan to follow, one day at a time */
export function PlanView({content, place, showName = false, action, dayHeading: Heading = 'h1'}: PlanViewProps) {
    const {days} = content
    const layout = useLayout()
    const [dayId, setDayId] = useState(() => place === undefined ? null : lastDayId(place))
    // the first day, also when the chosen one is gone
    const index = Math.max(0, days.findIndex(({id}) => id === dayId))
    const day: Day | undefined = days[index]
    usePageColor(day && dayColor(index))

    const movements = day?.movements.filter(({exercises}) => exercises.length > 0) ?? []
    const {openId, open, close} = useOpenMovement(
        layout === 'phone',
        // not from an earlier workout, for which the day is no longer remembered
        (id) => dayId !== null && movements.some((movement) => movement.id === id),
    )
    const opened = movements.find(({id}) => id === openId)
    useWakeLock(layout === 'phone' && opened !== undefined)

    const remember = (id: string) => { if (place !== undefined) rememberDay(place, id) }
    const openMovement = (id: string) => {
        if (day) remember(day.id)
        open(id)
    }
    const selectDay = (id: string, transition: 'day' | 'day-back' = 'day') => {
        remember(id)
        if (id === day?.id) return
        withTransition(transition, () => {
            close()
            setDayId(id)
            document.documentElement.scrollTop = 0
        })
    }
    const swipe = useSwipe((to) => {
        // the next day is on the side where its number is
        const next = to === (textDir(days[0].name) === 'rtl' ? 'right' : 'left')
        const target = days[index + (next ? 1 : -1)]
        if (target) selectDay(target.id, to === 'left' ? 'day' : 'day-back')
    })

    if (!day) {
        return (
            <div className="flex flex-col gap-4 px-5 py-4">
                <PlanLine content={content} showName={showName} action={action}/>
                <p>This plan has no days yet</p>
            </div>
        )
    }

    const beside: Movement | undefined = opened
        ?? movements.find(({exercises}) => exercises.some(hasPicture))
        ?? movements[0]
    const sideBySide = layout !== 'phone' && beside !== undefined

    return (
        <div className={classNames({'grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)]': sideBySide})}>
            <div className={classNames('@container', {'min-h-dvh': sideBySide})}>
                <div className="px-5 pt-2 empty:hidden lg:pt-5">
                    <PlanLine content={content} showName={showName} action={action}/>
                </div>
                <DayPicker
                    days={days}
                    currentDayId={day.id}
                    onSelect={(id) => selectDay(id)}
                    title={<Heading dir="auto" className={`display min-w-0 break-words ${titleSize(day.name)}`}>{day.name}</Heading>}
                />
                {/* at least as high as this on a phone, so that a short day can be swiped too */}
                <div className="max-md:min-h-[45dvh]" {...(layout === 'phone' ? swipe : {})}>
                    <p dir="auto" className="px-5 pt-1 pb-3 text-[0.9375rem] break-words empty:pb-2 md:pb-4">{day.info}</p>
                    <MovementList movements={movements} selectedId={sideBySide ? beside.id : undefined} onOpen={(id, picture) => sideBySide ? openMovement(id) : withTransition('open', () => openMovement(id), picture)}/>
                </div>
            </div>
            {sideBySide ? (
                <section
                    key={beside.id}
                    aria-label={movementName(beside)}
                    className={classNames('sticky top-3 my-3 me-3 self-start overflow-y-auto rounded-2xl border-2 border-ink bg-white pb-20 break-words', layout === 'desktop' ? 'h-[calc(100dvh-24px)]' : 'h-[calc(100dvh-90px)]')}
                >
                    <MovementDetails movement={beside}/>
                </section>
            ) : opened && (
                <Dialog
                    page
                    title={movementName(opened)}
                    onClose={close}
                    steps={{index: movements.indexOf(opened), count: movements.length, onGo: (to) => openMovement(movements[to].id)}}
                    returnFocus={() => document.getElementById(focusIds.row(opened.id))}
                >
                    <MovementDetails movement={opened}/>
                </Dialog>
            )}
        </div>
    )
}

const movementName = ({exercises}: Movement) => exercises.map(({name}) => name).join(' & ')

/** In parts of the column's width, so that a short name fits beside the day numbers */
const titleSize = (name: string) =>
    name.length <= 5 ? 'text-[min(3.25rem,12.5cqw)] md:text-[min(3.25rem,11.5cqw)] lg:text-[min(4.5rem,15cqw)]'
        : name.length <= 6 ? 'text-[min(2.5rem,10cqw)] lg:text-[min(3.25rem,11cqw)]'
        : name.length <= 16 ? 'text-[2.5rem] lg:text-[3.25rem]' : 'text-[1.75rem] lg:text-[2.25rem]'

/** What is above the day: the plan's name, its days and something to do with it */
function PlanLine({content: {name, days}, showName, action}: Pick<PlanViewProps, 'content' | 'showName' | 'action'>) {
    const count = days.length
    return (
        <div dir={textDir(name)} className="flex flex-wrap items-center justify-between gap-3 text-[0.9375rem]">
            <div className="flex min-w-0 flex-wrap gap-x-2 break-words">
                {showName && <p dir="auto" className="min-w-0 font-semibold">{name}</p>}
                {count > 0 && <p dir="ltr">{count} {count === 1 ? 'day' : 'days'}{count <= 7 && ' / week'}</p>}
            </div>
            {action}
        </div>
    )
}
