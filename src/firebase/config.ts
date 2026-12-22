import type {FirebaseOptions} from 'firebase/app'

/** npm run emulators:start, then VITE_USE_EMULATORS=1 npm run dev */
export const emulated = import.meta.env.VITE_USE_EMULATORS === '1'

/** The web config of the real project. It is public, and grants no access by itself. */
const project: FirebaseOptions | null = null

/** null until there is a Firebase project; signing in is then unavailable. */
export const firebaseConfig: FirebaseOptions | null = emulated
    ? {projectId: 'demo-workout', apiKey: 'demo', authDomain: 'demo-workout.firebaseapp.com'}
    : project
