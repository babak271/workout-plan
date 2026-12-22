// The built-in exercise library: static files under public/library,
// rebuilt by scripts/import-everkinetic.mjs.

export interface LibraryExercise {
    id: string
    title: string
    primary: string[]
    secondary: string[]
    equipment: string[]
    /** paths under the library folder, relaxation before tension */
    svg: string[]
}

const libraryUrl = (path: string) => `${import.meta.env.BASE_URL}library/${path}`

/** Fetches a library file on first use and keeps it; a failure is forgotten. */
function cachedJson<T>(file: string): () => Promise<T> {
    let cache: Promise<T> | undefined
    return () => cache ??= fetch(libraryUrl(file))
        .then(response => {
            if (!response.ok) throw new Error(`${file}: ${response.status}`)
            return response.json() as Promise<T>
        })
        .catch(error => {
            cache = undefined
            throw error
        })
}

export const loadLibrary = cachedJson<LibraryExercise[]>('index.json')

const loadAllSteps = cachedJson<Record<string, string[]>>('steps.json')

export async function loadSteps(id: string): Promise<string[]> {
    return (await loadAllSteps())[id] ?? []
}

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/**
 * Exercises whose title has every word of the query, the exact title first.
 * `muscle` is a label from muscleLabel and matches primary muscles only.
 */
export function searchLibrary(all: LibraryExercise[], query: string, muscle: string | null): LibraryExercise[] {
    const wanted = words(query)
    const exact = wanted.join(' ')
    const isExact = (e: LibraryExercise) => Number(words(e.title).join(' ') === exact)

    return all
        .filter(e => muscle === null || e.primary.some(source => muscleLabel(source) === muscle))
        .filter(e => {
            const title = words(e.title).join(' ')
            return wanted.every(word => title.includes(word))
        })
        .sort((a, b) => isExact(b) - isExact(a))
}

const MUSCLE_LABELS = new Map([
    ['biceps brachii', 'Biceps'],
    ['triceps brachii', 'Triceps'],
    ['pectoralis major', 'Chest'],
    ['quadriceps', 'Quads'],
    ['deltoid', 'Shoulders'],
    ['abdominals', 'Abs'],
    ['gastrocnemius', 'Calves'],
    ['soleus', 'Calves'],
    ['latissimus dorsi', 'Lats'],
    ['ischiocrural muscles', 'Hamstrings'],
    ['erector spinae', 'Lower back'],
    ['trapezius', 'Traps'],
    ['glutaeus maximus', 'Glutes'],
    ['obliques', 'Obliques'],
    ['forearm', 'Forearms'],
    ['core', 'Core'],
    ['hip abductors', 'Hip abductors'],
    ['upper back', 'Upper back'],
    ['back', 'Back'],
    // odd and misspelled names upstream; the data is kept as it is
    ['deltoideus (clavicula)', 'Shoulders'],
    ['bicpes', 'Biceps'],
    ['should', 'Shoulders'],
])

export function muscleLabel(source: string): string {
    return MUSCLE_LABELS.get(source) ?? source
}

export function drawingUrls(e: LibraryExercise): string[] {
    return e.svg.map(libraryUrl)
}
