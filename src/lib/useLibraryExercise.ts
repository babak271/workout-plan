import {useEffect, useState} from 'react'
import {type LibraryExercise, loadLibrary} from './library.ts'

/** Undefined until, or unless, the library has it. */
export function useLibraryExercise(id: string | null): LibraryExercise | undefined {
    const [loaded, setLoaded] = useState<LibraryExercise>()

    useEffect(() => {
        if (id === null) return
        let wanted = true
        loadLibrary().then(
            (all) => wanted && setLoaded(all.find((e) => e.id === id)),
            () => {}, // the plan is still usable without pictures
        )
        return () => {
            wanted = false
        }
    }, [id])

    return loaded?.id === id ? loaded : undefined
}
