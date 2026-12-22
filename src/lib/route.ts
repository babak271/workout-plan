export type Route =
    | { page: 'home' }
    | { page: 'plans' }
    | { page: 'about' }
    | { page: 'plan' | 'edit'; id: string }
    | { page: 'share'; shareId: string }

/** Anything unknown gives home. */
export function parseHash(hash: string): Route {
    if (hash === '#/plans') return {page: 'plans'}
    if (hash === '#/about') return {page: 'about'}
    // IDs have no slashes, since they become part of a Firestore path
    const [, page, id] = /^#\/(plan|edit|s)\/([\w-]+)$/.exec(hash) ?? []
    if (page === 's') return {page: 'share', shareId: id}
    if (page === 'plan' || page === 'edit') return {page, id}
    return {page: 'home'}
}

export function toHash(route: Route): string {
    switch (route.page) {
        case 'home':
            return '#/'
        case 'plan':
        case 'edit':
            return `#/${route.page}/${route.id}`
        case 'share':
            return `#/s/${route.shareId}`
        default:
            return `#/${route.page}`
    }
}
