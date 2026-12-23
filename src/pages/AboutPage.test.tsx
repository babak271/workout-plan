import {render, screen, within} from '@testing-library/react'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import App from '../App'
import {memoryStore, resetSession, setSession, setVisitorStore} from '../test/session'

vi.mock('../firebase/session', () => import('../test/session'))

const open = (hash: string) => {
    history.replaceState(null, '', hash)
    render(<App/>)
}
const main = () => within(screen.getByRole('main'))
const href = (name: string) => screen.getByRole('link', {name}).getAttribute('href')

beforeEach(() => {
    resetSession()
    localStorage.clear()
})

describe('the About page', () => {
    // a condition of the licence, for which no sign-in or Firebase may be needed
    test('credits the drawings before Firebase has loaded', () => {
        open('#/about')
        expect(screen.getByRole('heading', {level: 1}).textContent).toBe('About')
        expect(href('Everkinetic')).toBe('https://github.com/everkinetic/data')
        expect(href('CC BY-SA 4.0')).toBe('https://creativecommons.org/licenses/by-sa/4.0/')
        expect(main().getByText('The drawings are unchanged.', {exact: false})).toBeTruthy()
        expect(main().getByText(/shows them on coloured backgrounds/)).toBeTruthy()
        expect(main().getByText(/stored in Google Firebase.*unless you share a link/)).toBeTruthy()
    })

    test.each(['#/', '#/plans', '#/plan/starter', '#/plan/p1', '#/edit/new', '#/s/x', '#/about'])(
        'is linked from %s', (hash) => {
            open(hash)
            setVisitorStore(memoryStore())
            setSession('signedOut')
            expect(href('About')).toBe('#/about')
        })
})
