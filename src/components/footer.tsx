import type {ComponentType, SVGProps} from 'react'
import EditIcon from '../assets/edit.svg?react'
import HomeIcon from '../assets/home.svg?react'
import PlansIcon from '../assets/bar.svg?react'
import type {Route} from '../lib/route.ts'
import {useRoute} from '../lib/useRoute.ts'

/** The plan on screen, which the Edit button opens */
function currentPlanId(route: Route, homePlanId: string): string | null {
    if (route.page === 'home') return homePlanId
    return route.page === 'plan' || route.page === 'edit' ? route.id : null
}

/** `homePlanId` is the plan that the home page shows. */
export default function Footer({homePlanId}: { homePlanId: string }) {
    const {route, go} = useRoute()
    const planId = currentPlanId(route, homePlanId)

    return (
        <>
            <div className="sticky -bottom-20 w-full pb-30 z-40 bg-white pointer-events-none"></div>
            <footer className="flex justify-between items-center z-50 bg-white shadow-lg rounded fixed bottom-0 left-0 w-full h-16">
                <FooterButton label="Home" Icon={HomeIcon} current={route.page === 'home'} onClick={() => go({page: 'home'})}/>
                <FooterButton label="My plans" Icon={PlansIcon} current={route.page === 'plans'} onClick={() => go({page: 'plans'})}/>
                <FooterButton
                    label="Edit"
                    Icon={EditIcon}
                    current={route.page === 'edit'}
                    onClick={planId === null ? undefined : () => go({page: 'edit', id: planId})}
                />
            </footer>
        </>
    )
}

interface FooterButtonProps {
    label: string
    Icon: ComponentType<SVGProps<SVGSVGElement>>
    current: boolean
    /** disabled without it */
    onClick?: () => void
}

function FooterButton({label, Icon, current, onClick}: FooterButtonProps) {
    return (
        <button
            type="button"
            aria-current={current ? 'page' : undefined}
            disabled={!onClick}
            className="flex h-full min-w-22 cursor-pointer flex-col items-center justify-center disabled:cursor-default disabled:opacity-50"
            onClick={onClick}
        >
            <Icon className={`h-6 w-6 ${current ? 'fill-(--color-primary)' : 'fill-(--color-secondary)'}`}/>
            <span className="text-xs">{label}</span>
        </button>
    )
}
