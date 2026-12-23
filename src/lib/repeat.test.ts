import {expect, test} from 'vitest'
import {splitRepeat} from './repeat'

test.each([
    ['3×12 (2 s pause each rep)', '3×12', '2 s pause each rep'],
    ['7 sets (FST7)', '7 sets', 'FST7'],
    ['12-10-8-6', '12-10-8-6', ''],
    ['(slow)', '(slow)', ''],
    ['3×10 (each side) slowly', '3×10 (each side) slowly', ''],
    ['3 (a) (b)', '3 (a)', 'b'],
    ['3×10 ()', '3×10 ()', ''],
    ['', '', ''],
])('%s', (text, main, note) => {
    expect(splitRepeat(text)).toEqual({main, note})
})
