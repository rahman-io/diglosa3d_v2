import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { diglosaOfflineManifestPlugin } from './src/plugins/offlineManifestPlugin.ts';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      diglosaOfflineManifestPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.webmanifest',
        includeAssets: [
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'apple-touch-icon.png',
        ],
        manifest: {
          id: './',
          name: 'Diglosa',
          short_name: 'Diglosa',
          description:
            'Taklukan Monster, Kuasai Bahasa! Petualangan RPG 3D Bahasa Inggris A1 hingga IELTS — dapat dimainkan penuh secara offline dengan pembaruan otomatis.',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          orientation: 'landscape',
          start_url: './',
          scope: './',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          globPatterns: [
            '**/*.{js,css,html,ico,png,jpg,jpeg,svg,mp3,woff,woff2,webmanifest}',
          ],
          globIgnores: [
            '**/offline-manifest.json',
            '**/assets/aistudio/Screenshot_*',
            '**/assets/aistudio/Gemini_Generated_Image_*',
            '**/assets/aistudio/DOKUMENTASI_*',
            '**/assets/aistudio/image_43c655bd.png',
          ],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [
            /offline-manifest\.json/,
            /^\/api\//,
            /\/assets\//,
            /\.(?:js|css|mjs|map|json|png|jpe?g|webp|svg|ico|mp3|woff2?)$/i,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/offline-manifest\.json/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ sameOrigin, url }) =>
                sameOrigin && url.pathname.includes('/assets/') && /\.mp3$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'diglosa-offline-assets-v3',
                rangeRequests: true,
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({ sameOrigin, url }) =>
                sameOrigin &&
                url.pathname.includes('/assets/') &&
                /\.(?:png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'diglosa-offline-assets-v3',
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 1800,
      rolldownOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('/three/') || id.includes('\\three\\')) {
                return 'vendor-three';
              }
              if (id.includes('/firebase/') || id.includes('\\firebase\\') || id.includes('@firebase')) {
                return 'vendor-firebase';
              }
              if (
                id.includes('/react/') ||
                id.includes('\\react\\') ||
                id.includes('/react-dom/') ||
                id.includes('\\react-dom\\') ||
                id.includes('/scheduler/') ||
                id.includes('\\scheduler\\')
              ) {
                return 'vendor-react';
              }
              if (id.includes('/lucide-react/') || id.includes('\\lucide-react\\') || id.includes('/motion/') || id.includes('\\motion\\')) {
                return 'vendor-ui';
              }
            }
            if (
              id.includes('/src/data/vocabCatalog') ||
              id.includes('/src/data/duolingoChallenges') ||
              id.includes('/src/data/desaSchoolExplanations')
            ) {
              return 'vocab-data';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
