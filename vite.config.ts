import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'
import {VitePWA} from 'vite-plugin-pwa'
import {DRAWINGS_CACHE} from './src/lib/drawings_cache'

export default defineConfig({
    base: '/workout-plan/',
    plugins: [
        react(),
        svgr(),
        // Only in the built site, not in `npm run dev`
        VitePWA({
            // A new version is used from the next time the app opens. Nothing reloads by itself.
            registerType: 'autoUpdate',
            injectRegister: 'script-defer',
            manifest: {
                name: 'Workout Plan',
                short_name: 'Workout',
                description: 'Your workout plans, day by day',
                display: 'standalone',
                background_color: '#ffffff',
                theme_color: undefined, // the bars follow the colour of the page
                icons: [
                    {src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png'},
                    {src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png'},
                    {src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
                ],
            },
            workbox: {
                // everything except the drawings, which are 11 MB together
                globPatterns: ['**/*.{html,js,css,woff2}', 'assets/*.svg', 'library/*.json'],
                runtimeCaching: [{
                    // the plans that were opened have theirs put here by lib/drawings_cache.ts
                    urlPattern: ({url, sameOrigin}) => sameOrigin && url.pathname.includes('/library/svg/'),
                    handler: 'StaleWhileRevalidate',
                    options: {cacheName: DRAWINGS_CACHE},
                }],
            },
        }),
    ],
})
