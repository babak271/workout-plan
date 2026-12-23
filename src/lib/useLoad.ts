import {useCallback, useEffect, useState} from 'react'

type Result<T> =
    | { state: 'loading' }
    | { state: 'done', value: T }
    | { state: 'failed', error: unknown }

export type Load<T> = Result<T> & { retry: () => void }

const LOADING = {state: 'loading'} as const

/** Runs `load` now and whenever a different function is given, so keep it in a useMemo. Without one it waits. */
export function useLoad<T>(load: (() => Promise<T>) | null): Load<T> {
    const [answer, setAnswer] = useState<{ load: unknown, result: Result<T> }>()
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        if (!load) return
        let wanted = true
        const finish = (result: Result<T>) => { if (wanted) setAnswer({load, result}) }
        load().then((value) => finish({state: 'done', value}), (error: unknown) => finish({state: 'failed', error}))
        return () => { wanted = false }
    }, [load, attempt])

    const retry = useCallback(() => {
        setAnswer(undefined)
        setAttempt((n) => n + 1)
    }, [])

    // an answer to an earlier question does not count
    return {...load && answer?.load === load ? answer.result : LOADING, retry}
}
