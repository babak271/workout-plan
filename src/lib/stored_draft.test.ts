import {beforeEach, expect, test} from 'vitest'
import type {PlanContent} from '../types/plan'
import {findDraft, forgetDraft, keepDraft} from './stored_draft'

const content: PlanContent = {name: '', description: '', days: []}
const draft = {page: 'a', id: 'a', content, known: ['x']}
const fresh = {page: 'new', id: 'made-here', content, known: []}

beforeEach(() => sessionStorage.clear())

test('finds a draft by its owner and its page, until it is forgotten', () => {
    keepDraft('alice', draft)
    expect(findDraft('alice', 'a')).toEqual(draft)
    expect(findDraft('alice', 'b')).toBeNull()
    expect(findDraft('bob', 'a')).toBeNull()
    forgetDraft('alice', 'a')
    expect(findDraft('alice', 'a')).toBeNull()
})

test('finds the draft of a new plan by its ID too', () => {
    keepDraft('alice', fresh)
    expect(findDraft('alice', 'new')).toEqual(fresh)
    expect(findDraft('alice', 'made-here')).toEqual(fresh)
    expect(findDraft('bob', 'made-here')).toBeNull()
})

test.each([
    ['no JSON', '{'],
    ['null', 'null'],
    ['a list', '[]'],
    ['no plan', JSON.stringify({...draft, content: {name: 'x'}})],
    ['an ID that is not a string', JSON.stringify({...draft, id: 5})],
    ['an ID that would be another path', JSON.stringify({...draft, id: 'a/b'})],
    ['nothing about what it replaces', JSON.stringify({...draft, known: undefined})],
    ['something odd about what it replaces', JSON.stringify({...draft, known: [5]})],
])('ignores %s', (_, text) => {
    keepDraft('alice', draft)
    const key = sessionStorage.key(0)!
    sessionStorage.setItem(key, text)
    expect(findDraft('alice', 'a')).toBeNull()
})
