import {useState} from 'react'
import {useSession} from './session'

/** Makes a value once for each person who signs in while this is on screen, and gives them theirs again if they return. */
export function usePerUser<T>(make: () => T): T {
    const {uid} = useSession()
    const [made] = useState(() => new Map<string | null, T>())
    if (!made.has(uid)) made.set(uid, make())
    return made.get(uid)!
}
