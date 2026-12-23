import {expect, test} from 'vitest'
import {textDir} from './text_dir'

test.each([
    ['Squat', 'ltr'],
    ['Squat اسکوات', 'ltr'],
    ['3 اسکوات', 'rtl'],
    ['(پرس) press', 'rtl'],
    ['3×12', 'ltr'],
    ['', 'ltr'],
])('%s is %s', (text, dir) => {
    expect(textDir(text)).toBe(dir)
})
