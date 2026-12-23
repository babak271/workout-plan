import {configDefaults, defineConfig, mergeConfig} from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(viteConfig, defineConfig({
    test: {
        environment: 'jsdom',
        setupFiles: ['./src/test/setup.ts'],
        // the rules tests need the Firebase emulator, which only runs in Docker
        exclude: [...configDefaults.exclude, 'tests/rules/**'],
    },
}))
