// The day last used of each plan on this device: a phone may close the app in the middle of a workout.
// Not in sessionStorage, which is lost when an app on the Home Screen is closed.
const KEY = 'lastDays'

/** Longer than a workout and its breaks, and short enough that the next workout starts at the first day */
export const REMEMBER_MS = 4 * 60 * 60 * 1000

interface LastDay {
    dayId: string
    /** when it was last used */
    at: number
}

/** A time in the future comes from a clock that was wrong. */
function isRecent(value: unknown): value is LastDay {
    const {dayId, at} = (value ?? {}) as Partial<LastDay>
    if (typeof dayId !== 'string' || typeof at !== 'number') return false
    const age = Date.now() - at
    return age >= 0 && age < REMEMBER_MS
}

/** Those that still count, by place. Storage may be switched off in the browser. */
function read(): Map<string, LastDay> {
    try {
        const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
        return new Map(Object.entries(raw ?? {}).filter((entry): entry is [string, LastDay] => isRecent(entry[1])))
    } catch {
        return new Map()
    }
}

/** `place` is where the plan is shown: its ID, 'starter', or 's/' and a share ID. The day may be gone by now. */
export const lastDayId = (place: string): string | null => read().get(place)?.dayId ?? null

export function rememberDay(place: string, dayId: string) {
    const days = read().set(place, {dayId, at: Date.now()})
    try {
        localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(days)))
    } catch {
        // full or blocked: a reload then shows the first day
    }
}
