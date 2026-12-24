import {expect, test} from 'vitest'
import {splitSteps} from './instructions'

test.each([
    ['Stand up.\n\n Sit down. ', ['Stand up.', 'Sit down.']],
    ['1. Stand up.\n2) Sit down.', ['Stand up.', 'Sit down.']],
    ['۱. بایست\n۲. بنشین', ['بایست', 'بنشین']],
    ['2.5 kg more\n10 times', ['2.5 kg more', '10 times']],
    [' \n', []],
])('splitSteps(%j)', (text, steps) => expect(splitSteps(text)).toEqual(steps))
