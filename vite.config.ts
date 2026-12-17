import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages sirve la app en /multitools-app/
export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.1.0') },
  base: '/multitools-app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Avisos push de Cardmarket (public/push-sw.js)
        importScripts: ['push-sw.js'],
        // Las fotos de ejercicios se guardan al verlas por primera vez para usarlas sin conexión
        runtimeCaching: [
          {
            urlPattern: /\/exercises\/.*\.jpg$/,
            handler: 'CacheFirst',
            options: { cacheName: 'exercise-images', expiration: { maxEntries: 200 } },
          },
        ],
      },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Multitools',
        short_name: 'Multitools',
        description: 'Tus herramientas del día a día',
        lang: 'es',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f1020',
        theme_color: '#0f1020',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
