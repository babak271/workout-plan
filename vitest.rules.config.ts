import {defineConfig} from 'vitest/config'

// Tests against the Firestore emulator: npm run emulators:start, then npm run test:rules
export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/rules/**/*.test.ts'],
        globalSetup: ['./tests/rules/global-setup.ts'],
        // the files share one emulator and clear it between tests
        fileParallelism: false,
    },
})
