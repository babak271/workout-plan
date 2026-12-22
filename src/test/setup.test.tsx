import {render} from '@testing-library/react'
import {expect, test} from 'vitest'

// these two run in order: the second sees what the first left behind
test('renders something', () => {
    render(<p>left over</p>)
    expect(document.body.textContent).toBe('left over')
})

test('starts with an empty page', () => {
    expect(document.body.innerHTML).toBe('')
})
