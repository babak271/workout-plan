import {cleanup} from '@testing-library/react'
import {afterEach} from 'vitest'

// Node 25 has a localStorage of its own, which does not work without a file and hides the one of jsdom
const {jsdom} = globalThis as unknown as { jsdom: { window: Window } }
Object.defineProperty(globalThis, 'localStorage', {value: jsdom.window.localStorage, configurable: true})

// The tests are on a phone unless they stub matchMedia. The one of jsdom answers for a screen 1024 pixels wide
Object.defineProperty(globalThis, 'matchMedia', {value: undefined, configurable: true, writable: true})

// Testing Library only does this by itself when Vitest globals are on
afterEach(cleanup)
