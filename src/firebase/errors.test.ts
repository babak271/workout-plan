import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {errorMessage, ServiceError, toServiceError, withTimeout} from './errors'

const log = vi.spyOn(console, 'error')
beforeEach(() => { log.mockReset().mockImplementation(() => {}) })

const unreachable = 'Can\'t reach the service. Check your connection. In some countries you may need a VPN.'

test.each([
    ['unreachable', unreachable],
    ['quota', 'The app has reached its free limit. Try again tomorrow, or tell the person who runs it.'],
    ['invalid', 'This plan can\'t be opened.'],
    ['popup', 'Google sign-in didn\'t open. If you\'re inside another app, open this page in Safari or Chrome.'],
    ['unknown', 'Something went wrong. Try again.'],
] as const)('the message for %s', (kind, message) => {
    expect(errorMessage(new ServiceError(kind))).toBe(message)
})

test('anything else gets the message for unknown', () => {
    for (const error of [new Error('internal detail'), 'text', null, undefined]) {
        expect(errorMessage(error)).toBe('Something went wrong. Try again.')
    }
})

describe('toServiceError', () => {
    test.each([
        ['unavailable', 'unreachable'],
        ['deadline-exceeded', 'unreachable'],
        ['unknown', 'unreachable'], // what Firestore calls a request that got no answer
        ['auth/network-request-failed', 'unreachable'],
        ['auth/internal-error', 'unreachable'], // Google's script did not load
        ['resource-exhausted', 'quota'],
        ['auth/popup-blocked', 'popup'],
        ['auth/operation-not-supported-in-this-environment', 'popup'],
        ['auth/web-storage-unsupported', 'popup'],
        ['permission-denied', 'unknown'],
        ['toString', 'unknown'],
    ])('%s gives %s', (code, kind) => {
        const cause = Object.assign(new Error('x'), {code})
        expect(toServiceError(cause)).toMatchObject({kind, cause})
    })

    // where Google is blocked, an HTML page may answer instead of Firestore
    test('an answer that is not JSON gives unreachable', () => {
        expect(toServiceError(new SyntaxError('Unexpected token <')).kind).toBe('unreachable')
    })

    test('keeps a ServiceError as it is', () => {
        const error = new ServiceError('invalid')
        expect(toServiceError(error)).toBe(error)
        expect(log).not.toHaveBeenCalled()
    })

    test('logs the code and the message of the cause, and nothing else of it', () => {
        toServiceError(Object.assign(new Error('Refused.'), {
            code: 'auth/internal-error', customData: {email: 'someone@example.com', _tokenResponse: 'secret'},
        }))
        expect(log.mock.calls).toEqual([['auth/internal-error', 'Refused.']])
    })

    // Firestore passes it on as it is, or as an error of its own
    test.each([
        ['SyntaxError', new SyntaxError('Unexpected token x, "{"name":"Legs"x" is not valid JSON')],
        ['unknown', Object.assign(new Error('SyntaxError: Unexpected token x, "{"name":"Legs"x" is not valid JSON'), {code: 'unknown'})],
    ])('does not log the answer that a %s quotes', (code, error) => {
        toServiceError(error)
        expect(log.mock.calls).toEqual([[code, 'The answer was not JSON.']])
    })

    test.each(['text', null, undefined])('copes with %s as the cause', (cause) => {
        expect(toServiceError(cause).kind).toBe('unknown')
    })
})

describe('withTimeout', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    test('gives up after 10 seconds and tells the call', async () => {
        let signal: AbortSignal | undefined
        const call = withTimeout((s) => {
            signal = s
            return new Promise(() => {})
        })
        const failed = expect(call).rejects.toMatchObject({kind: 'unreachable'})
        await vi.advanceTimersByTimeAsync(9_999)
        expect(signal?.aborted).toBe(false)
        await vi.advanceTimersByTimeAsync(1)
        await failed
        expect(signal?.aborted).toBe(true)
    })

    test('leaves no timer behind', async () => {
        await expect(withTimeout(async () => 'done')).resolves.toBe('done')
        await expect(withTimeout(() => Promise.reject(new Error('x')))).rejects.toThrow('x')
        expect(vi.getTimerCount()).toBe(0)
    })
})
