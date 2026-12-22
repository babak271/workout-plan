import {expect, test} from 'vitest'
import html from '../index.html?raw'

// a blocked stylesheet can hold up the whole page, so the starter plan must not wait on Google
test('index.html loads nothing from Google', () => {
    expect(html).not.toMatch(/googleapis\.com|gstatic\.com/)
})
