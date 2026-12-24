import {useMemo} from 'react'
import {loadSteps} from './library.ts'
import {useLoad} from './useLoad.ts'

const NONE: string[] = []

/** How to do a library exercise. Empty until, or unless, the library has it: the rest is still worth showing. */
export function useLibrarySteps(id: string | null): string[] {
    const load = useLoad(useMemo(() => id === null ? null : () => loadSteps(id), [id]))
    return load.state === 'done' ? load.value : NONE
}
