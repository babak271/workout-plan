import {configDefaults, defineConfig, mergeConfig} from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(viteConfig, defineConfig({
    test: {
        environment: 'jsdom',
        // since version 4, Vitest no longer takes this from `base`; the links and drawings need it
        env: {BASE_URL: viteConfig.base!},
        setupFiles: ['./src/test/setup.ts'],
        // the rules tests need the Firebase emulator, which only runs in Docker
        exclude: [...configDefaults.exclude, 'tests/rules/**'],
    },
}))
