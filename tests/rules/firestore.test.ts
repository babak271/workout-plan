import {readFileSync} from 'node:fs'
import {afterAll, beforeAll, beforeEach, describe, expect, it} from 'vitest'
import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment,
    type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
    collection,
    deleteDoc,
    deleteField,
    doc,
    type Firestore,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    setLogLevel,
    Timestamp,
    updateDoc,
    where,
    writeBatch,
} from 'firebase/firestore'
import {LIMITS} from '../../src/lib/plan'

type Data = Record<string, unknown>

let env: RulesTestEnvironment
let alice: Firestore
let bob: Firestore
let visitor: Firestore

/** when the seeded documents were written */
const EARLIER = Timestamp.fromDate(new Date('2026-01-01T00:00:00Z'))

const days = (count: number) => Array.from({length: count}, (_, i) => ({id: `d${i}`, name: 'Day', info: '', movements: []}))

const content = () => ({name: 'Legs', description: 'Three days', days: days(3)})

/** alice's plan, as written when it is new */
const newPlan = (): Data => ({
    ownerUid: 'alice',
    ...content(),
    shareId: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
})

/** alice's plan, as written over the seeded one */
const savedPlan = (): Data => ({...newPlan(), createdAt: EARLIER})

/** alice's share, as written when it is new or replaced */
const newShare = (): Data => ({ownerUid: 'alice', planId: 'mine', ...content(), sharedAt: serverTimestamp()})

/** puts alice's plan `plans/mine` and her share `shares/link` in the database */
const seed = () => env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as unknown as Firestore
    await setDoc(doc(db, 'plans/mine'), {...savedPlan(), updatedAt: EARLIER})
    await setDoc(doc(db, 'shares/link'), {...newShare(), sharedAt: EARLIER})
})

beforeAll(async () => {
    setLogLevel('silent') // every expected denial would be logged otherwise
    env = await initializeTestEnvironment({
        projectId: 'demo-workout',
        // read from disk, so that the tests never run against rules the container has not picked up
        firestore: {
            host: '127.0.0.1',
            port: 8080,
            rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
        },
    })
    const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore
    alice = as('alice')
    bob = as('bob')
    visitor = env.unauthenticatedContext().firestore() as unknown as Firestore
})

beforeEach(async () => {
    await env.clearFirestore()
    await seed()
})

afterAll(() => env?.cleanup())

describe('a plan', () => {
    const rename = () => ({name: 'Arms', updatedAt: serverTimestamp()})

    it('can be created, read, updated and deleted by its owner', async () => {
        const plan = doc(alice, 'plans/new')
        await assertSucceeds(setDoc(plan, newPlan()))
        expect((await assertSucceeds(getDoc(plan))).data()?.name).toBe('Legs')
        await assertSucceeds(updateDoc(plan, rename()))
        await assertSucceeds(deleteDoc(plan))
    })

    it('can be listed by its owner', async () => {
        const mine = query(collection(alice, 'plans'), where('ownerUid', '==', 'alice'))
        expect((await assertSucceeds(getDocs(mine))).size).toBe(1)
    })

    it('that does not exist reads as empty for a signed-in user', async () => {
        const snapshot = await assertSucceeds(getDoc(doc(alice, 'plans/gone')))
        expect(snapshot.exists()).toBe(false)
    })

    it('that does not exist cannot be asked for by a visitor', async () => {
        await assertFails(getDoc(doc(visitor, 'plans/gone')))
    })

    it('cannot be listed with everyone else’s', async () => {
        await assertFails(getDocs(collection(alice, 'plans')))
    })

    it('cannot be listed by another user or a visitor', async () => {
        for (const db of [bob, visitor]) {
            await assertFails(getDocs(query(collection(db, 'plans'), where('ownerUid', '==', 'alice'))))
        }
    })

    describe.each([
        ['another user', () => bob],
        ['a visitor', () => visitor],
    ])('is closed to %s, who', (_, other) => {
        it('cannot read it', async () => {
            await assertSucceeds(getDoc(doc(alice, 'plans/mine')))
            await assertFails(getDoc(doc(other(), 'plans/mine')))
        })

        it('cannot update it', async () => {
            const change = rename()
            await assertFails(updateDoc(doc(other(), 'plans/mine'), change))
            await assertSucceeds(updateDoc(doc(alice, 'plans/mine'), change))
        })

        it('cannot delete it', async () => {
            await assertFails(deleteDoc(doc(other(), 'plans/mine')))
            await assertSucceeds(deleteDoc(doc(alice, 'plans/mine')))
        })
    })

    it('cannot be taken over by writing another owner onto its ID', async () => {
        const theirs = {...savedPlan(), ownerUid: 'bob'}
        await assertSucceeds(setDoc(doc(bob, 'plans/bobs'), {...newPlan(), ownerUid: 'bob'}))
        await assertFails(setDoc(doc(bob, 'plans/mine'), theirs))
    })

    it('cannot be created for someone else', async () => {
        await assertSucceeds(setDoc(doc(alice, 'plans/new'), newPlan()))
        await assertFails(setDoc(doc(alice, 'plans/other'), {...newPlan(), ownerUid: 'bob'}))
    })

    it('cannot be created by a visitor', async () => {
        await assertFails(setDoc(doc(visitor, 'plans/new'), newPlan()))
        await assertSucceeds(setDoc(doc(alice, 'plans/new'), newPlan()))
    })

    it('cannot be handed to someone else', async () => {
        await assertSucceeds(updateDoc(doc(alice, 'plans/mine'), rename()))
        await assertFails(updateDoc(doc(alice, 'plans/mine'), {...rename(), ownerUid: 'bob'}))
    })

    it('can record its share link and drop it again', async () => {
        const plan = doc(alice, 'plans/mine')
        await assertSucceeds(updateDoc(plan, {shareId: 'link', updatedAt: serverTimestamp()}))
        await assertSucceeds(updateDoc(plan, {shareId: null, updatedAt: serverTimestamp()}))
    })

    it('keeps its creation time', async () => {
        const plan = doc(alice, 'plans/mine')
        await assertSucceeds(setDoc(plan, savedPlan()))
        await assertFails(setDoc(plan, {...savedPlan(), createdAt: serverTimestamp()}))
    })

    it('must take its creation time from the server', async () => {
        await assertSucceeds(setDoc(doc(alice, 'plans/new'), newPlan()))
        await assertFails(setDoc(doc(alice, 'plans/other'), {...newPlan(), createdAt: EARLIER}))
    })

    // a time of the client's own choosing is a fixed past one: its "now" can equal the server's by chance
    it('must take its update time from the server', async () => {
        await assertSucceeds(setDoc(doc(alice, 'plans/new'), newPlan()))
        await assertFails(setDoc(doc(alice, 'plans/other'), {...newPlan(), updatedAt: EARLIER}))
    })

    it('cannot be changed without a new update time', async () => {
        const plan = doc(alice, 'plans/mine')
        await assertFails(updateDoc(plan, {name: 'Arms'}))
        await assertSucceeds(updateDoc(plan, rename()))
    })
})

describe('a share', () => {
    it('can be fetched by ID by anyone', async () => {
        for (const db of [visitor, bob]) {
            expect((await assertSucceeds(getDoc(doc(db, 'shares/link')))).data()?.name).toBe('Legs')
        }
    })

    it('that does not exist reads as empty', async () => {
        const snapshot = await assertSucceeds(getDoc(doc(visitor, 'shares/gone')))
        expect(snapshot.exists()).toBe(false)
    })

    it('cannot be listed, not even by its owner', async () => {
        for (const db of [visitor, alice]) {
            await assertFails(getDocs(collection(db, 'shares')))
        }
        await assertFails(getDocs(query(collection(alice, 'shares'), where('ownerUid', '==', 'alice'))))
    })

    it('can be created, replaced and deleted by its owner', async () => {
        const share = doc(alice, 'shares/new')
        await assertSucceeds(setDoc(share, newShare()))
        await assertSucceeds(setDoc(share, {...newShare(), name: 'Arms'}))
        await assertSucceeds(deleteDoc(share))
    })

    it('cannot be replaced by another user, under either name', async () => {
        await assertSucceeds(setDoc(doc(bob, 'shares/bobs'), {...newShare(), ownerUid: 'bob'}))
        await assertFails(setDoc(doc(bob, 'shares/link'), {...newShare(), ownerUid: 'bob'}))
        await assertFails(setDoc(doc(bob, 'shares/link'), newShare()))
        await assertSucceeds(setDoc(doc(alice, 'shares/link'), newShare()))
    })

    it('cannot be updated by another user', async () => {
        const change = {name: 'Arms', sharedAt: serverTimestamp()}
        await assertFails(updateDoc(doc(bob, 'shares/link'), change))
        await assertSucceeds(updateDoc(doc(alice, 'shares/link'), change))
    })

    it('cannot be deleted by another user or a visitor', async () => {
        await assertFails(deleteDoc(doc(bob, 'shares/link')))
        await assertFails(deleteDoc(doc(visitor, 'shares/link')))
        await assertSucceeds(deleteDoc(doc(alice, 'shares/link')))
    })

    it('cannot be created by a visitor', async () => {
        await assertFails(setDoc(doc(visitor, 'shares/new'), newShare()))
        await assertSucceeds(setDoc(doc(alice, 'shares/new'), newShare()))
    })

    it('cannot be created under someone else’s name', async () => {
        await assertSucceeds(setDoc(doc(alice, 'shares/new'), newShare()))
        await assertFails(setDoc(doc(alice, 'shares/other'), {...newShare(), ownerUid: 'bob'}))
    })

    it('cannot be handed to someone else', async () => {
        await assertSucceeds(setDoc(doc(alice, 'shares/link'), newShare()))
        await assertFails(setDoc(doc(alice, 'shares/link'), {...newShare(), ownerUid: 'bob'}))
    })

    it('must take its time from the server', async () => {
        await assertSucceeds(setDoc(doc(alice, 'shares/new'), newShare()))
        await assertFails(setDoc(doc(alice, 'shares/other'), {...newShare(), sharedAt: EARLIER}))
        await assertFails(updateDoc(doc(alice, 'shares/link'), {name: 'Arms'}))
    })
})

// so that removing something twice, or from a second device, does not fail
describe.each(['plans', 'shares'])('deleting from %s an ID that does not exist', (kind) => {
    it('is allowed for a signed-in user', async () => {
        await assertSucceeds(deleteDoc(doc(alice, kind, 'gone')))
    })

    it('is refused for a visitor', async () => {
        await assertFails(deleteDoc(doc(visitor, kind, 'gone')))
    })
})

describe('removing a plan together with its share', () => {
    const remove = (planId: string, shareId: string) => {
        const batch = writeBatch(alice)
        batch.delete(doc(alice, 'plans', planId))
        batch.delete(doc(alice, 'shares', shareId))
        return batch.commit()
    }

    it('works when the share is already gone', async () => {
        await assertSucceeds(remove('mine', 'gone'))
        expect((await getDoc(doc(alice, 'plans/mine'))).exists()).toBe(false)
    })

    it('works a second time', async () => {
        await assertSucceeds(remove('mine', 'link'))
        await assertSucceeds(remove('mine', 'link'))
    })
})

// Both kinds of document, both when new and when written over an old one
describe.each([
    {writing: 'a new plan', path: (n: number) => `plans/new${n}`, valid: newPlan, text: []},
    {writing: 'over a plan', path: () => 'plans/mine', valid: savedPlan, text: []},
    {writing: 'a new share', path: (n: number) => `shares/new${n}`, valid: newShare, text: ['planId']},
    {writing: 'over a share', path: () => 'shares/link', valid: newShare, text: ['planId']},
])('writing $writing', ({path, valid, text}) => {
    let count = 0
    const write = (data: Data) => setDoc(doc(alice, path(count++)), data)

    it.each<[string, Data]>([
        ['a name at the limit', {name: 'a'.repeat(LIMITS.name)}],
        ['a Persian name at the limit', {name: 'پ'.repeat(LIMITS.name)}],
        ['a description at the limit', {description: 'a'.repeat(LIMITS.info)}],
        ['as many days as allowed', {days: days(LIMITS.days)}],
        ['empty text and no days', {name: '', description: '', days: []}],
    ])('allows %s', async (_, change) => {
        await assertSucceeds(write({...valid(), ...change}))
    })

    it.each<[string, Data]>([
        ['a name over the limit', {name: 'a'.repeat(LIMITS.name + 1)}],
        ['a description over the limit', {description: 'a'.repeat(LIMITS.info + 1)}],
        ['too many days', {days: days(LIMITS.days + 1)}],
        ['days that are not a list', {days: 'x'}],
        // short enough to pass the size limit, so only the type check can stop them
        ['a name that is not text', {name: ['x']}],
        ['a description that is not text', {description: ['x']}],
        ['an extra field', {image: 'https://example.com/a.png'}],
        ...text.map((field): [string, Data] => [`a ${field} that is not text`, {[field]: 5}]),
    ])('refuses %s', async (_, change) => {
        await assertSucceeds(write(valid()))
        await assertFails(write({...valid(), ...change}))
    })

    it.each(Object.keys(valid()))('refuses a document without %s', async (field) => {
        await assertSucceeds(write(valid()))
        const partial = valid()
        delete partial[field]
        await assertFails(write(partial))
    })
})

describe('the share ID of a plan', () => {
    it('is text or null', async () => {
        const plan = doc(alice, 'plans/mine')
        await assertSucceeds(setDoc(plan, {...savedPlan(), shareId: 'link'}))
        await assertFails(setDoc(plan, {...savedPlan(), shareId: 5}))
        await assertFails(updateDoc(plan, {shareId: deleteField(), updatedAt: serverTimestamp()}))
    })
})

describe('anything else in the database', () => {
    it('is closed', async () => {
        await assertFails(setDoc(doc(alice, 'other/x'), {ownerUid: 'alice'}))
        await assertFails(getDoc(doc(alice, 'other/x')))
    })
})
