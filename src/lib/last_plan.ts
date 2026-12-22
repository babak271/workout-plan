// The plan last opened on this device, for the home page. Storage may be switched off in the browser.
const KEY = 'lastPlanId'

export function lastPlanId(): string | null {
    try {
        return localStorage.getItem(KEY)
    } catch {
        return null
    }
}

export function rememberPlan(id: string) {
    try {
        localStorage.setItem(KEY, id)
    } catch {
        // home then shows the starter
    }
}
