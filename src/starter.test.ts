import {describe, expect, test} from 'vitest'
import {parseContent} from './lib/plan'
import {isAllowedEmbed} from './lib/video'
import {starter} from './starter'
import raw from './starter.json?raw'

const movements = starter.days.flatMap((day) => day.movements)
const exercises = movements.flatMap((movement) => movement.exercises)

describe('the starter plan', () => {
    test('is a valid plan that parsing leaves unchanged', () => {
        expect(parseContent(starter)).toEqual(starter)
    })

    test('has 3 days of 8 movements', () => {
        expect(starter.name).toBe('3-day starter plan')
        expect(starter.days.map((day) => day.movements.length)).toEqual([8, 8, 8])
    })

    test('uses the agreed library drawings and no others', () => {
        const pictured = exercises.filter((exercise) => exercise.libraryId)
        expect(pictured.map(({name, libraryId}) => [name, libraryId])).toEqual([
            ['Close-Grip Lat Pulldown', '0096'],
            ['Reverse Grip Barbell', '0026'],
            ['Lying Dumbbell Tricep Extension', '0184'],
            ['Smith Machine Chest Press', '0081'],
            ['Chest Press cable on bench', '0057'],
            ['Push-Up', '0077'],
            ['Dumbbell upper chest press', '0061'],
            ['Cable Crossover Dumbbell (completely slow)', '0048'],
            ['Standing Dumbbell Front Raises', '0033'],
            ['Barbell Squat Drop Set', '0122'],
            ['Leg Extension Machine (FST-7)', '0142'],
            ['Dumbbell Romanian Deadlift', '0107'],
            ['Standing Leg Curl Machine', '0120'],
            ['Dumbbell Lunges to Failure', '0115'],
        ])
    })

    test('embeds no pictures', () => {
        expect(raw).not.toContain('data:image')
    })

    test('keeps the 19 videos, with their start times', () => {
        const videos = exercises.flatMap((exercise) => exercise.video ?? [])
        expect(videos.every(isAllowedEmbed)).toBe(true)
        expect(videos.filter((url) => url.includes('youtube.com'))).toHaveLength(11)
        expect(videos.filter((url) => url.includes('aparat.com'))).toHaveLength(8)
        expect(videos.filter((url) => url.includes('?start='))).toEqual([
            'https://www.youtube.com/embed/9PLazQW3A_c?start=85',
            'https://www.youtube.com/embed/vE2qXTC5OuE?start=85',
        ])
    })

    test('has no id twice', () => {
        const ids = [...starter.days, ...movements, ...exercises].map((item) => item.id)
        expect(new Set(ids).size).toBe(ids.length)
    })
})
