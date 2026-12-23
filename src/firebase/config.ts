import type {FirebaseOptions} from 'firebase/app'

/** npm run emulators:start, then VITE_USE_EMULATORS=1 npm run dev */
export const emulated = import.meta.env.VITE_USE_EMULATORS === '1'

/** The web config of the real project. It is public, and grants no access by itself. */
const project: FirebaseOptions | null = {
    apiKey: 'AIzaSyCt0LG0xcRRl_BmP1RtCTa0thSC0ebj12E',
    authDomain: 'workout-plan-4f953.firebaseapp.com',
    projectId: 'workout-plan-4f953',
    storageBucket: 'workout-plan-4f953.firebasestorage.app',
    messagingSenderId: '120317731630',
    appId: '1:120317731630:web:2827524d6e0bba2fc050bf',
}

/** Without one (null), signing in is unavailable. */
export const firebaseConfig: FirebaseOptions | null = emulated
    ? {projectId: 'demo-workout', apiKey: 'demo', authDomain: 'demo-workout.firebaseapp.com'}
    : project
