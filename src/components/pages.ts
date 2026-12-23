import type {Route} from '../lib/route.ts'
import {useRoute} from '../lib/useRoute.ts'
import type {IconName} from './icon.tsx'

interface PageLink {
    label: string
    icon: IconName
    current: boolean
    /** disabled without it */
    onClick?: () => void
}

/** The plan on screen, which the Edit button opens */
function currentPlanId(route: Route, homePlanId: string): string | null {
    if (route.page === 'home') return homePlanId
    return route.page === 'plan' || route.page === 'edit' ? route.id : null
}

/** The pages that the footer and the sidebar lead to. `homePlanId` is the plan that the home page shows. */
export function usePages(homePlanId: string): { pages: PageLink[], onAbout: boolean } {
    const {route, go} = useRoute()
    const planId = currentPlanId(route, homePlanId)
    return {
        pages: [
            {label: 'Home', icon: 'home', current: route.page === 'home', onClick: () => go({page: 'home'})},
            {label: 'My plans', icon: 'plans', current: route.page === 'plans', onClick: () => go({page: 'plans'})},
            {
                label: 'Edit',
                icon: 'edit',
                current: route.page === 'edit',
                onClick: planId === null ? undefined : () => go({page: 'edit', id: planId}),
            },
        ],
        onAbout: route.page === 'about',
    }
}
