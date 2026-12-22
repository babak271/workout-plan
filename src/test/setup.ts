import {cleanup} from '@testing-library/react'
import {afterEach} from 'vitest'

// Testing Library only does this by itself when Vitest globals are on
afterEach(cleanup)
