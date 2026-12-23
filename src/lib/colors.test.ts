import {expect, test} from 'vitest'
import {dayColor, planColor} from './colors'

test('days repeat their colours after six', () => {
    expect(dayColor(0)).toBe('var(--color-day-1)')
    expect(dayColor(5)).toBe('var(--color-day-6)')
    expect(dayColor(6)).toBe('var(--color-day-1)')
})

test('a plan always has the same colour, and plans differ', () => {
    expect(planColor('a')).toBe(planColor('a'))
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f'].map(planColor)).size).toBeGreaterThan(1)
})
