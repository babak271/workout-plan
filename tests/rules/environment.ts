import {readFileSync} from 'node:fs'
import {initializeTestEnvironment} from '@firebase/rules-unit-testing'

export const PROJECT = 'demo-workout'
export const HOST = '127.0.0.1'
export const PORT = 8080

/** The emulator with the rules read from disk, so that tests never use rules the container has not picked up. */
export const startEnvironment = () => initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
        host: HOST,
        port: PORT,
        rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    },
})
