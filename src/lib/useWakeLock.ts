import {useEffect} from 'react'

/** Keeps the screen on while `active`, if the browser can. */
export function useWakeLock(active: boolean) {
    useEffect(() => {
        if (!active || !navigator.wakeLock) return
        let wanted = true
        let lock: WakeLockSentinel | undefined
        const request = () => {
            if (document.visibilityState !== 'visible') return
            navigator.wakeLock.request('screen').then((given) => {
                if (wanted) lock = given
                else void given.release()
            }, () => {}) // refused, for example to save the battery
        }
        request()
        // the browser takes it back when the page is hidden
        document.addEventListener('visibilitychange', request)
        return () => {
            wanted = false
            document.removeEventListener('visibilitychange', request)
            void lock?.release()
        }
    }, [active])
}
