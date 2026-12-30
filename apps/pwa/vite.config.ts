import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'maskable-512x512.png',
        'data/*.json',
      ],
      manifest: {
        name: 'AgriMitra — Crop Advisory',
        short_name: 'AgriMitra',
        description:
          'Offline-first, hyper-local crop disease, pest, and nutrient deficiency advisory PWA.',
        theme_color: '#587529',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Raised so FP16 LiteRT models (8.0 MB / 7.8 MB) and LiteRT WASM (~11 MB) precache cleanly offline.
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,json,bin,tflite,woff2}', 'litert/litert_wasm_internal.{js,wasm}'],
        runtimeCaching: [
          {
            urlPattern: /^\/data\/.*\.json$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'agrimitra-kb-cache',
            },
          },
          {
            urlPattern: /^\/(models|litert)\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'agrimitra-models-cache',
            },
          },
        ],
      },
    }),
  ],
});
