import type {Day, Exercise, Movement, PlanContent} from '../types/plan'
import {isAllowedEmbed} from './video'

/** Longest texts and lists a plan may have. `info` also limits the plan description. */
export const LIMITS = {
    name: 100,
    info: 500,
    repeat: 100,
    /** per exercise; the longest steps in the library just fit */
    instructions: 1000,
    days: 14,
    /** per day */
    movements: 40,
    /** per movement */
    exercises: 6,
}

/** A random (v4) UUID. crypto.randomUUID is missing on plain-http addresses, such as a phone on the LAN. */
export function newId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}

export function emptyPlan(): PlanContent {
    return {
        name: 'My plan',
        description: '',
        days: [{id: newId(), name: 'Day 1', info: '', movements: []}],
    }
}

export const copyMovement = ({exercises}: Movement): Movement => ({
    id: newId(),
    exercises: exercises.map((exercise) => ({...exercise, id: newId()})),
})

export const copyDay = (day: Day): Day => ({...day, id: newId(), movements: day.movements.map(copyMovement)})

export function copyContent(content: PlanContent): PlanContent {
    return {
        name: content.name,
        description: content.description,
        days: content.days.map(copyDay),
    }
}

/** The name with the next number that is not taken: "Push" gives "Push 2", and "Week 1" gives "Week 2". */
export function copyName(name: string, taken: string[]): string {
    const [, before, digits] = /^(.*\s)?([0-9]{1,6}|[۰-۹]{1,6})$/su.exec(name.trim()) ?? []
    const persian = digits !== undefined && digits >= '۰'
    const write = (number: number) => persian
        ? String(number).replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
        : String(number)
    const base = digits === undefined ? `${name.trim()} ` : before ?? ''
    let number = digits === undefined ? 2
        : Number(digits.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))) + 1
    for (; ; number++) {
        const written = write(number)
        const copy = base.slice(0, LIMITS.name - written.length) + written
        if (!taken.includes(copy)) return copy
    }
}

type Fields = Record<string, unknown>

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max

/** null if `raw` is not a list, is longer than `max`, or has an item that does not parse */
function parseList<T>(raw: unknown, max: number, parse: (item: Fields) => T | null): T[] | null {
    if (!Array.isArray(raw) || raw.length > max) return null
    const list: T[] = []
    for (const item of raw) {
        const parsed = isObject(item) ? parse(item) : null
        if (parsed === null) return null
        list.push(parsed)
    }
    return list
}

/** What to keep of the text in an exercise's `video`, which may come from anyone */
type ReadVideo = (video: string) => string | null

const parseExercise = (readVideo: ReadVideo) => ({id, name, repeat, libraryId, video, instructions}: Fields): Exercise | null => {
    if (typeof id !== 'string' || !isText(name, LIMITS.name) || !isText(repeat, LIMITS.repeat)) return null
    if (typeof instructions === 'string' && instructions.length > LIMITS.instructions) return null
    return {
        id,
        name,
        repeat,
        // a bad picture or video is dropped rather than losing the whole plan
        libraryId: typeof libraryId === 'string' && /^\d{4}$/.test(libraryId) ? libraryId : null,
        video: typeof video === 'string' ? readVideo(video) : null,
        // not even undefined, which Firestore refuses
        ...typeof instructions === 'string' && {instructions},
    }
}

const parseMovement = (readVideo: ReadVideo) => ({id, exercises}: Fields): Movement | null => {
    const parsed = parseList(exercises, LIMITS.exercises, parseExercise(readVideo))
    return typeof id === 'string' && parsed ? {id, exercises: parsed} : null
}

const parseDay = (readVideo: ReadVideo) => ({id, name, info, movements}: Fields): Day | null => {
    if (typeof id !== 'string' || !isText(name, LIMITS.name) || !isText(info, LIMITS.info)) return null
    const parsed = parseList(movements, LIMITS.movements, parseMovement(readVideo))
    return parsed ? {id, name, info, movements: parsed} : null
}

function parse(raw: unknown, readVideo: ReadVideo): PlanContent | null {
    if (!isObject(raw)) return null
    const {name, description, days} = raw
    if (!isText(name, LIMITS.name) || !isText(description, LIMITS.info)) return null
    const parsed = parseList(days, LIMITS.days, parseDay(readVideo))
    return parsed ? {name, description, days: parsed} : null
}

/** Checks data from outside the app. Returns a clean copy, or null if it is not a plan. */
export const parseContent = (raw: unknown) => parse(raw, (video) => isAllowedEmbed(video) ? video : null)

/** The same for a draft of the editor, where `video` holds whatever has been typed so far. Not safe to show as a plan. */
export const parseDraft = (raw: unknown) => parse(raw, (video) => video)

/**
 * A text that is the same for the same content as parseContent reads it, whatever fields come with it.
 * Content that is not a plan has one too, which no plan has.
 */
export function fingerprint(raw: unknown): string {
    const {name, description, days} = (parseContent(raw) ?? raw ?? {}) as Fields
    return JSON.stringify([name, description, days])
}

/** A copy of `list` with one item moved, or `list` itself if either position is outside it. */
export function move<T>(list: T[], from: number, to: number): T[] {
    const inside = (index: number) => index >= 0 && index < list.length
    if (!inside(from) || !inside(to)) return list
    const result = [...list]
    result.splice(to, 0, ...result.splice(from, 1))
    return result
}
