// Imports nothing from Firebase, so that pages can show errors without loading it.

const MESSAGES = {
    unreachable: 'Can\'t reach the service. Check your connection. In some countries you may need a VPN.',
    quota: 'The app has reached its free limit. Try again tomorrow, or tell the person who runs it.',
    invalid: 'This plan can\'t be opened.',
    popup: 'Google sign-in didn\'t open. If you\'re inside another app, open this page in Safari or Chrome.',
    unknown: 'Something went wrong. Try again.',
}

export type ErrorKind = keyof typeof MESSAGES

export class ServiceError extends Error {
    readonly kind: ErrorKind
    /** what really happened, for debugging */
    readonly cause: unknown

    constructor(kind: ErrorKind, cause?: unknown) {
        super(MESSAGES[kind])
        this.name = 'ServiceError'
        this.kind = kind
        this.cause = cause
    }
}

/** What to tell the person */
export const errorMessage = (error: unknown): string =>
    error instanceof ServiceError ? error.message : MESSAGES.unknown

const KINDS = new Map<unknown, ErrorKind>([
    ['unavailable', 'unreachable'],
    ['deadline-exceeded', 'unreachable'],
    ['unknown', 'unreachable'], // what firestore/lite calls a request that got no answer
    ['auth/network-request-failed', 'unreachable'],
    // The Google script that sign-in needs did not load. Other failures have this code too; see the console for those.
    ['auth/internal-error', 'unreachable'],
    ['resource-exhausted', 'quota'],
    ['auth/popup-blocked', 'popup'],
    ['auth/operation-not-supported-in-this-environment', 'popup'],
    ['auth/web-storage-unsupported', 'popup'],
])

/** The `code` of a Firebase error */
export const errorCode = (error: unknown): unknown => (error as { code?: unknown } | null)?.code

/**
 * Tells the console what really happened. Only the code and the message:
 * the rest of a Firebase error can hold an email address or a token.
 */
export function logCause(error: unknown) {
    const {name, code = name, message} = Object(error)
    // A SyntaxError quotes the answer, which may be a plan. Firestore may put its text in an error of its own.
    const quotes = error instanceof SyntaxError || /SyntaxError/.test(message)
    console.error(code, quotes ? 'The answer was not JSON.' : message)
}

export function toServiceError(error: unknown): ServiceError {
    if (error instanceof ServiceError) return error
    logCause(error)
    // firestore/lite expects JSON; where Google is blocked, a web page may answer instead
    const kind = error instanceof SyntaxError ? 'unreachable' : KINDS.get(errorCode(error)) ?? 'unknown'
    return new ServiceError(kind, error)
}

/** How long to wait for Firebase, which may never answer where it is blocked */
export const TIMEOUT_MS = 10_000

/** Throws `unreachable` when `call` takes too long, and aborts the signal it was given. */
export async function withTimeout<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            controller.abort()
            reject(new ServiceError('unreachable'))
        }, TIMEOUT_MS)
    })
    try {
        return await Promise.race([call(controller.signal), timeout])
    } finally {
        clearTimeout(timer)
    }
}
