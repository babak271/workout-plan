import type {RulesTestEnvironment} from '@firebase/rules-unit-testing'
import {deleteApp, type FirebaseApp, initializeApp} from 'firebase/app'
import {
    connectFirestoreEmulator,
    deleteDoc,
    doc,
    type Firestore,
    getDoc,
    getFirestore,
    serverTimestamp,
    setDoc,
    setLogLevel,
} from 'firebase/firestore/lite'
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'
import {createPlanStore, type PlanStore} from '../../src/firebase/store'
import {fingerprint, LIMITS} from '../../src/lib/plan'
import type {Plan, PlanContent} from '../../src/types/plan'
import {HOST, PORT, PROJECT, startEnvironment} from './environment'

let env: RulesTestEnvironment
const apps: FirebaseApp[] = []

/** the store uses firestore/lite, which rules-unit-testing does not offer */
function connect(uid: string | null, port = PORT): { db: Firestore, store: PlanStore } {
    const app = initializeApp({projectId: PROJECT}, `${uid}-${port}`)
    apps.push(app)
    const db = getFirestore(app)
    connectFirestoreEmulator(db, HOST, port, uid ? {mockUserToken: {sub: uid}} : {})
    return {db, store: createPlanStore(db, uid)}
}

let db: Firestore
let alice: PlanStore
let bob: PlanStore
let visitor: PlanStore

const content = (name: string): PlanContent => ({
    name,
    description: 'Three days',
    days: [{
        id: 'd1',
        name: 'Day 1',
        info: '',
        movements: [{id: 'm1', exercises: [{id: 'e1', name: 'Squat', repeat: '3×10', libraryId: '0122', video: null}]}],
    }],
})

/** saves a plan and returns it as a page would hold it */
async function saved(id: string, name = id): Promise<Plan> {
    await alice.save(id, content(name))
    return (await alice.get(id))!
}

/** shares a plan that nobody stops sharing meanwhile */
const link = async (plan: Plan) => (await alice.share(plan))!

const stored = async (path: string) => (await getDoc(doc(db, path))).data()

/** how many links there are, which the rules let nobody ask */
async function shareCount(): Promise<number> {
    let count = NaN
    await env.withSecurityRulesDisabled(async (context) => {
        count = (await context.firestore().collection('shares').get()).size
    })
    return count
}

/** passes the rules, but its only day is not a day */
const broken = {name: 'Broken', description: '', days: [{id: 5}]}

/** stores alice's plan without the app, also over an older one */
const storeRaw = (id: string, raw: object) => env.withSecurityRulesDisabled(async (context) => {
    const now = new Date()
    await context.firestore().doc(`plans/${id}`)
        .set({...raw, ownerUid: 'alice', shareId: null, createdAt: now, updatedAt: now})
})

beforeAll(async () => {
    setLogLevel('silent')
    env = await startEnvironment()
    ;({db, store: alice} = connect('alice'))
    bob = connect('bob').store
    visitor = connect(null).store
})

beforeEach(() => env.clearFirestore())

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

afterAll(async () => {
    await env?.cleanup()
    await Promise.all(apps.map(deleteApp))
})

describe('save', () => {
    it('creates a plan that reads back the same', async () => {
        await alice.save('a', content('Legs'))
        expect(await alice.get('a')).toEqual({...content('Legs'), id: 'a', shareId: null})
    })

    it('twice with one ID leaves one plan', async () => {
        await alice.save('a', content('First'))
        const {createdAt} = (await stored('plans/a'))!
        await alice.save('a', content('Second'))
        expect((await alice.list()).map((plan) => plan.name)).toEqual(['Second'])
        expect((await stored('plans/a'))!.createdAt).toEqual(createdAt)
    })

    it('twice at the same time leaves one plan', async () => {
        await Promise.all([alice.save('a', content('One')), alice.save('a', content('Two'))])
        expect(await alice.list()).toHaveLength(1)
    })

    it('after sharing keeps the share ID', async () => {
        const shareId = await link(await saved('a'))
        await alice.save('a', content('Edited'))
        expect(await alice.get('a')).toMatchObject({name: 'Edited', shareId})
    })

    it('stores only what a plan has', async () => {
        const plan = await saved('a')
        await alice.save('a', plan) // a Plan is also a PlanContent, with an ID and a share ID
        expect(Object.keys((await stored('plans/a'))!).sort())
            .toEqual(['createdAt', 'days', 'description', 'name', 'ownerUid', 'shareId', 'updatedAt'])
    })
})

/** holds back the first request to `method`, so that it reaches Firestore only when released */
function hold(method: string) {
    const send = fetch
    let release = () => {}
    const released = new Promise<void>((resolve) => { release = resolve })
    let answered = Promise.resolve()
    let held = false
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
        if (held || !String(args[0]).endsWith(`:${method}`)) return send(...args)
        held = true
        const answer = released.then(() => send(...args))
        answered = answer.then(() => {})
        return answer
    })
    return {
        isHeld: () => held,
        async arrive() {
            release()
            await answered
            await new Promise((resolve) => setTimeout(resolve, 200)) // time for a request that should not follow
        },
    }
}

/** lets the 10 seconds pass for a `call` whose request is held back */
async function timesOut(call: () => Promise<unknown>, request: ReturnType<typeof hold>) {
    vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
    const failed = expect(call()).rejects.toMatchObject({kind: 'unreachable'})
    await vi.waitFor(() => expect(request.isHeld()).toBe(true))
    await vi.advanceTimersByTimeAsync(10_000)
    await failed
    vi.useRealTimers()
}

describe('a save that timed out', () => {
    it.each([
        ['a new plan', 'batchGet', false],
        ['a new plan', 'commit', false],
        ['an existing plan', 'batchGet', true],
        ['an existing plan', 'commit', true],
    ])('for %s, stuck at %s, does not replace the one after it', async (_, method, exists) => {
        if (exists) await saved('a')
        const request = hold(method)
        await timesOut(() => alice.save('a', content('Stuck')), request)

        await alice.save('a', content('Retried'))
        await request.arrive()

        expect((await alice.list()).map((plan) => plan.name)).toEqual(['Retried'])
    })

    it('but went through can be repeated', async () => {
        const send = fetch
        vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
            const answer = await send(...args)
            if (String(args[0]).endsWith(':commit')) throw new TypeError('Failed to fetch') // the answer got lost
            return answer
        })
        await expect(alice.save('a', content('Legs'))).rejects.toMatchObject({kind: 'unreachable'})
        vi.unstubAllGlobals()

        await alice.save('a', content('Legs'))
        expect(await alice.list()).toHaveLength(1)
    })
})

describe('a save that knows what it replaces', () => {
    const start = fingerprint(content('Start'))
    const mine = fingerprint(content('Mine'))
    const elsewhere = content('Changed elsewhere')

    it('writes nothing over a change made elsewhere, and says what is stored', async () => {
        await saved('a', 'Start')
        await alice.save('a', elsewhere)
        const before = await stored('plans/a')
        expect(await alice.save('a', content('Mine'), [start])).toBe(fingerprint(elsewhere))
        expect(await stored('plans/a')).toEqual(before)
    })

    it('notices a change that comes while it is saving', async () => {
        await saved('a', 'Start')
        const request = hold('commit')
        const saving = alice.save('a', content('Mine'), [start])
        await vi.waitFor(() => expect(request.isHeld()).toBe(true))
        await alice.save('a', elsewhere)
        await request.arrive()
        expect(await saving).toBe(fingerprint(elsewhere))
        expect(await alice.get('a')).toMatchObject(elsewhere)
    })

    it('is not stopped by sharing or unsharing', async () => {
        const plan = await saved('a', 'Start')
        await alice.share(plan)
        expect(await alice.save('a', content('Mine'), [start])).toBeNull()
        await alice.unshare(plan)
        expect(await alice.save('a', content('Again'), [mine])).toBeNull()
        expect(await alice.get('a')).toMatchObject(content('Again'))
    })

    it('goes ahead when the same content is stored already', async () => {
        await saved('a', 'Mine')
        expect(await alice.save('a', content('Mine'), [start])).toBeNull()
    })

    it('goes ahead over an earlier attempt that went through', async () => {
        await saved('a', 'Mine')
        expect(await alice.save('a', content('Edited since'), [start, mine])).toBeNull()
        expect(await alice.get('a')).toMatchObject(content('Edited since'))
    })

    it('replaces what it was told about, but not a further change', async () => {
        await saved('a', 'Start')
        await alice.save('a', elsewhere)
        const conflict = (await alice.save('a', content('Mine'), [start]))!
        await alice.save('a', content('Changed again'))
        expect(await alice.save('a', content('Mine'), [conflict])).toBe(fingerprint(content('Changed again')))
        expect(await alice.save('a', content('Mine'), [fingerprint(content('Changed again'))])).toBeNull()
        expect(await alice.get('a')).toMatchObject(content('Mine'))
    })

    it('creates a plan again that was deleted elsewhere', async () => {
        await alice.remove(await saved('a', 'Start'))
        expect(await alice.save('a', content('Mine'), [start])).toBeNull()
        expect(await alice.get('a')).toMatchObject(content('Mine'))
    })

    it('counts a malformed plan as different, and one malformed plan from another', async () => {
        await storeRaw('a', broken)
        const conflict = (await alice.save('a', content('Mine'), [start]))!
        expect(conflict).toBeTypeOf('string')
        await storeRaw('a', {...broken, days: [{id: 6}]})
        const next = (await alice.save('a', content('Mine'), [conflict]))!
        expect(next).toBeTypeOf('string')
        expect(await alice.save('a', content('Mine'), [next])).toBeNull()
        expect(await alice.get('a')).toMatchObject(content('Mine'))
    })
})

it('conflicts that are slow to come back share one 10-second limit', async () => {
    let requests = 0
    vi.stubGlobal('fetch', async (url: unknown) => {
        requests++
        if (String(url).endsWith(':batchGet')) {
            const missing = `projects/${PROJECT}/databases/(default)/documents/plans/a`
            return Response.json([{missing, readTime: '2026-01-01T00:00:00Z'}])
        }
        await new Promise((resolve) => setTimeout(resolve, 3_000))
        return Response.json({error: {message: 'conflict'}}, {status: 409})
    })
    vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']})
    const outcome = vi.fn()
    alice.save('a', content('Legs')).catch(outcome)

    await vi.advanceTimersByTimeAsync(9_900)
    expect(outcome).not.toHaveBeenCalled()
    expect(requests).toBeGreaterThan(4) // it did try again
    await vi.advanceTimersByTimeAsync(100)
    expect(outcome).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({kind: 'unreachable'}))

    // the last conflict arrives after the deadline
    const sent = requests
    await vi.advanceTimersByTimeAsync(20_000)
    expect(requests).toBe(sent)
})

describe('list', () => {
    it('has the person’s own plans, the last changed first', async () => {
        await saved('b')
        await saved('a')
        await bob.save('c', content('Bob’s'))
        await saved('b')
        expect((await alice.list()).map((plan) => plan.id)).toEqual(['b', 'a']) // not the order of the IDs
    })

    it('skips a broken plan', async () => {
        await saved('a')
        await storeRaw('bad', broken)
        expect((await alice.list()).map((plan) => plan.id)).toEqual(['a'])
        await expect(alice.get('bad')).rejects.toMatchObject({kind: 'invalid'})
    })
})

it('get returns null for a plan that does not exist', async () => {
    expect(await alice.get('gone')).toBeNull()
})

describe('share', () => {
    it('shows the plan as it was when last shared, under one link', async () => {
        const plan = await saved('a', 'Before')
        const shareId = await link(plan)
        expect(await visitor.getShare(shareId)).toEqual(content('Before'))

        await alice.save('a', content('After'))
        expect(await visitor.getShare(shareId)).toEqual(content('Before'))

        expect(await alice.share((await alice.get('a'))!)).toBe(shareId)
        expect(await visitor.getShare(shareId)).toEqual(content('After'))
    })

    it('reuses the link when the caller’s plan is out of date', async () => {
        const before = await saved('a')
        const shareId = await link(before)
        expect(before.shareId).toBeNull()
        expect(await alice.share(before)).toBe(shareId)
    })

    it('shows the stored plan, not the older one the caller has', async () => {
        const plan = await saved('a', 'Before')
        await alice.save('a', content('After'))
        expect(await visitor.getShare(await link(plan))).toEqual(content('After'))
    })

    it('refuses a plan that became malformed, and shares nothing', async () => {
        const plan = await saved('a')
        await storeRaw('a', broken)
        await expect(alice.share(plan)).rejects.toMatchObject({kind: 'invalid'})
        expect(await shareCount()).toBe(0)
        expect((await stored('plans/a'))!.shareId).toBeNull()
    })

    it('twice at the same time gives one link', async () => {
        const plan = await saved('a')
        const [one, two] = await Promise.all([alice.share(plan), alice.share(plan)])
        expect(one).toBe(two)
    })

    it('does not turn a link on again that was turned off elsewhere', async () => {
        const plan = await saved('a')
        const shareId = await link(plan)
        await alice.unshare(plan)
        expect(await alice.share({...plan, shareId})).toBeNull()
        expect(await alice.get('a')).toEqual(plan) // it has no share ID
        expect(await shareCount()).toBe(0)
    })

    it('does not turn it on either when that happens during the update', async () => {
        const plan = await saved('a')
        const shareId = await link(plan)
        const request = hold('commit')
        const update = alice.share({...plan, shareId})
        await vi.waitFor(() => expect(request.isHeld()).toBe(true))
        await alice.unshare(plan)
        await request.arrive()
        expect(await update).toBeNull()
        expect(await shareCount()).toBe(0)
    })

    it('updates the new link if the old one was replaced elsewhere', async () => {
        const plan = await saved('a')
        const old = await link(plan)
        await alice.unshare(plan)
        const fresh = await link(plan)
        await alice.save('a', content('After'))
        expect(await alice.share({...plan, shareId: old})).toBe(fresh)
        expect(await visitor.getShare(fresh)).toEqual(content('After'))
        expect(await shareCount()).toBe(1)
    })

    it('counts as a change to the plan', async () => {
        const plan = await saved('b')
        await saved('a')
        await alice.share(plan)
        expect((await alice.list()).map((p) => p.id)).toEqual(['b', 'a'])
    })

    it('fails for a plan that was deleted, without leaving a share', async () => {
        const plan = await saved('a')
        const shareId = await link(plan)
        await alice.remove(plan)
        await expect(alice.share({...plan, shareId})).rejects.toMatchObject({kind: 'unknown'})
        expect(await visitor.getShare(shareId)).toBeNull()
    })
})

describe.each(['unshare', 'remove'] as const)('%s', (action) => {
    let plan: Plan
    let shareId: string
    beforeEach(async () => {
        plan = await saved('a')
        shareId = await link(plan)
    })
    const gone = async () => {
        expect(await visitor.getShare(shareId)).toBeNull()
        expect(await alice.get('a')).toEqual(action === 'remove' ? null : plan)
    }

    it('turns the link off', async () => {
        await alice[action]((await alice.get('a'))!)
        await gone()
    })

    it('turns the link off when the caller’s plan is out of date', async () => {
        expect(plan.shareId).toBeNull()
        await alice[action](plan)
        await gone()
    })

    it('works when the share is already gone, and a second time', async () => {
        await deleteDoc(doc(db, 'shares', shareId))
        await alice[action]({...plan, shareId})
        await alice[action]({...plan, shareId})
        await gone()
    })
})

it('sharing after unsharing makes a new link', async () => {
    const plan = await saved('a')
    const old = await link(plan)
    await alice.unshare(plan)
    const fresh = await link(plan)
    expect(fresh).not.toBe(old)
    expect(await visitor.getShare(old)).toBeNull()
})

// otherwise the link that someone just turned off comes on
it.each(['batchGet', 'commit'])('unsharing defeats a first share that is stuck at %s', async (method) => {
    const plan = await saved('a')
    const request = hold(method)
    await timesOut(() => alice.share(plan), request)

    await alice.unshare(plan)
    await request.arrive()

    expect(await alice.get('a')).toEqual(plan) // it has no share ID
    expect(await shareCount()).toBe(0)
})

it('unsharing a plan that was deleted does nothing', async () => {
    const plan = await saved('a')
    await alice.remove(plan)
    await alice.unshare(plan)
    expect(await alice.get('a')).toBeNull()
})

it('a malformed share throws invalid', async () => {
    await setDoc(doc(db, 'shares/bad'), {...broken, ownerUid: 'alice', planId: 'a', sharedAt: serverTimestamp()})
    await expect(visitor.getShare('bad')).rejects.toMatchObject({kind: 'invalid'})
})

describe('exercise instructions', () => {
    /** a plan whose only exercise also has these fields */
    const withFields = (fields: object): PlanContent => {
        const plan = content('Legs')
        Object.assign(plan.days[0].movements[0].exercises[0], fields)
        return plan
    }

    it.each([
        ['with instructions', {instructions: 'Stand up.\nSit down.'}],
        ['with Persian instructions at the limit', {instructions: 'پ'.repeat(LIMITS.instructions)}],
        ['without instructions', {}],
    ])('a plan %s reads back the same, also when shared', async (_, fields) => {
        const plan = withFields(fields)
        await alice.save('a', plan)
        const back = (await alice.get('a'))!
        // toStrictEqual, so that instructions which are undefined do not count as none
        expect(back).toStrictEqual({...plan, id: 'a', shareId: null})
        expect(await visitor.getShare(await link(back))).toStrictEqual(plan)
    })

    // The rules cannot check inside a day, so they let these through and the app has to cope with them.
    /** writes alice's plan `a` and share `link` past the app, but not past the rules */
    async function writeRaw(instructions: unknown) {
        const raw = {...withFields({instructions}), ownerUid: 'alice'}
        const now = serverTimestamp()
        await setDoc(doc(db, 'plans/a'), {...raw, shareId: null, createdAt: now, updatedAt: now})
        await setDoc(doc(db, 'shares/link'), {...raw, planId: 'a', sharedAt: now})
    }

    it('over the limit pass the rules, but the app does not open the plan', async () => {
        await writeRaw('a'.repeat(LIMITS.instructions + 1))
        expect(await alice.list()).toEqual([])
        await expect(alice.get('a')).rejects.toMatchObject({kind: 'invalid'})
        await expect(visitor.getShare('link')).rejects.toMatchObject({kind: 'invalid'})
    })

    it.each([
        ['a number', 5],
        ['a list', ['x']],
        ['null', null],
    ])('that are %s pass the rules, but the app leaves them out', async (_, instructions) => {
        await writeRaw(instructions)
        expect(await alice.get('a')).toStrictEqual({...content('Legs'), id: 'a', shareId: null})
        expect(await visitor.getShare('link')).toStrictEqual(content('Legs'))
    })
})

it('everything but getShare needs a user', async () => {
    const plan = {...content('Legs'), id: 'a', shareId: null}
    const calls = [
        visitor.list(), visitor.get('a'), visitor.save('a', plan),
        visitor.remove(plan), visitor.share(plan), visitor.unshare(plan),
    ]
    for (const call of calls) await expect(call).rejects.toMatchObject({name: 'ServiceError', kind: 'unknown'})
})

it('no connection gives unreachable', async () => {
    const {store} = connect('alice', 1) // nothing listens on port 1
    await expect(store.list()).rejects.toMatchObject({kind: 'unreachable'})
    await expect(store.save('a', content('Legs'))).rejects.toMatchObject({kind: 'unreachable'})
    await expect(store.getShare('x')).rejects.toMatchObject({kind: 'unreachable'})
})

it.each([
    ['a used-up quota gives quota', 'quota', () => Response.json({error: {message: 'Quota exceeded.'}}, {status: 429})],
    // what a network that blocks Google may answer
    ['a web page instead of an answer gives unreachable', 'unreachable', () => new Response('<html>', {status: 403})],
])('%s', async (_, kind, answer) => {
    vi.stubGlobal('fetch', async () => answer())
    await expect(alice.list()).rejects.toMatchObject({kind})
    await expect(alice.save('a', content('Legs'))).rejects.toMatchObject({kind})
})
