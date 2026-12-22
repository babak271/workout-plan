// Unsaved changes in the editor, kept in the tab because a phone may discard a page in the background.
import type {PlanContent} from '../types/plan'
import {parseDraft} from './plan'

export interface StoredDraft {
    /** where it is edited: a plan's ID, or 'new' */
    page: string
    /** the plan that Save writes to; not `page` for a new plan, or for edits being saved as one */
    id: string
    content: PlanContent
    /** fingerprints of what Save may replace, see PlanStore.save */
    known: string[]
}

const storageKey = (ownerUid: string, page: string) => `draft/${ownerUid}/${page}`

const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]+$/.test(value)

const isTextList = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === 'string')

/** null if there is none, or if it cannot be read */
function read(ownerUid: string, page: string): StoredDraft | null {
    try {
        const raw = JSON.parse(sessionStorage.getItem(storageKey(ownerUid, page)) ?? 'null')
        const content = parseDraft(raw?.content)
        return content && isId(raw.id) && isTextList(raw.known) ? {page, id: raw.id, content, known: raw.known} : null
    } catch {
        return null
    }
}

/** The draft this person has for the page. That of a new plan is also found by the plan's ID. */
export function findDraft(ownerUid: string, page: string): StoredDraft | null {
    const draft = read(ownerUid, page)
    if (draft) return draft
    const newPlan = read(ownerUid, 'new')
    return newPlan?.id === page ? newPlan : null
}

export function keepDraft(ownerUid: string, {page, ...draft}: StoredDraft) {
    try {
        sessionStorage.setItem(storageKey(ownerUid, page), JSON.stringify(draft))
    } catch {
        // full or blocked: the draft is then only on screen
    }
}

export function forgetDraft(ownerUid: string, page: string) {
    try {
        sessionStorage.removeItem(storageKey(ownerUid, page))
    } catch {
        // then nothing was kept either
    }
}
