import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['fonts/*', 'apple-touch-icon.png', 'favicon-32.png', 'favicon-64.png'],
      manifest: {
        name: 'STC Checks',
        short_name: 'STC Checks',
        description: 'Trailer check out and check in',
        start_url: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F7F7F5',
        theme_color: '#09163A',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,otf,ttf,woff2}'],
        navigateFallback: '/index.html',
        // Download links from Teams always load the newest app, never an out of date offline copy.
        navigateFallbackDenylist: [/^\/api\//, /^\/pack\//],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
});
