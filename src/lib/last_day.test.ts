import {afterEach, beforeEach, expect, test, vi} from 'vitest'
import {lastDayId, REMEMBER_MS, rememberDay} from './last_day'

const NOW = new Date('2026-01-05T18:00:00Z').getTime()

beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({now: NOW})
})
afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

test('remembers a day for each plan', () => {
    rememberDay('a', 'legs')
    rememberDay('b', 'arms')
    rememberDay('a', 'back')
    expect(lastDayId('a')).toBe('back')
    expect(lastDayId('b')).toBe('arms')
    expect(lastDayId('c')).toBeNull()
    expect(lastDayId('constructor')).toBeNull()
})

test('forgets it after a workout, counted from the last time', () => {
    rememberDay('a', 'legs')
    vi.setSystemTime(NOW + REMEMBER_MS - 1)
    expect(lastDayId('a')).toBe('legs')
    rememberDay('a', 'legs')
    vi.setSystemTime(NOW + REMEMBER_MS)
    expect(lastDayId('a')).toBe('legs')
    vi.setSystemTime(NOW + 2 * REMEMBER_MS)
    expect(lastDayId('a')).toBeNull()
})

test('ignores a time in the future, from a clock that was wrong', () => {
    rememberDay('a', 'legs')
    vi.setSystemTime(NOW - 1)
    expect(lastDayId('a')).toBeNull()
})

test('does not keep old days in storage', () => {
    rememberDay('a', 'legs')
    vi.setSystemTime(NOW + REMEMBER_MS)
    rememberDay('b', 'arms')
    expect(localStorage.getItem('lastDays')).not.toContain('legs')
})

test.each(['{', 'null', '[]', '5', '{"a":null}', '{"a":"legs"}', `{"a":{"dayId":5,"at":${NOW}}}`, '{"a":{"dayId":"legs"}}'])(
    'ignores %s, and can still remember', (text) => {
        localStorage.setItem('lastDays', text)
        expect(lastDayId('a')).toBeNull()
        rememberDay('a', 'arms')
        expect(lastDayId('a')).toBe('arms')
    })

test('does without storage', () => {
    const blocked = () => { throw new Error('blocked') }
    vi.stubGlobal('localStorage', {getItem: blocked, setItem: blocked})
    rememberDay('a', 'legs')
    expect(lastDayId('a')).toBeNull()
})
