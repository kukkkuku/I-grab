import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' = 저장소 이름이 뭐든(GitHub Pages 하위 경로 포함) 같은 빌드가 동작한다.
const BUILD_ID = (process.env.GITHUB_SHA ?? 'local').slice(0, 7)
const BUILD_TIME = new Date().toISOString()
const BUILD_VERSION = `v${(JSON.parse(readFileSync('package.json', 'utf8')).version as string).split('.').slice(0, 2).join('.')}.${process.env.GITHUB_RUN_NUMBER ?? '0'}`
// 미리보기용 빌드(NO_PWA=1)는 서비스 워커를 넣지 않는다
const PWA = !process.env.NO_PWA

export default defineConfig({
  base: './',
  define: { __BUILD_VERSION__: JSON.stringify(BUILD_VERSION), __BUILD_ID__: JSON.stringify(BUILD_ID), __BUILD_TIME__: JSON.stringify(BUILD_TIME), __PWA__: JSON.stringify(PWA) },
  plugins: [
    react(),
    ...(PWA
      ? [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg', 'apple-touch-icon.png'],
            manifest: {
              name: 'I-grab',
              short_name: 'I-grab',
              description: '디자인 레퍼런스 사이트를 다니며 캡쳐를 모으는 앱',
              lang: 'ko',
              start_url: './',
              scope: './',
              display: 'standalone',
              background_color: '#f3f1ec',
              theme_color: '#f3f1ec',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'] },
          }),
        ]
      : []),
  ],
})
