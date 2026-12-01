import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // electron-vite leaves bundles unminified by default; minified, the renderer bundle is about a
  // third of the size, which is less to read, parse and compile on every launch.
  main: {
    build: { minify: true },
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: { '@shared': resolve('src/shared') } }
  },
  preload: {
    build: { minify: true },
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    build: { minify: true },
    plugins: [react()],
    resolve: { alias: { '@shared': resolve('src/shared'), '@': resolve('src/renderer/src') } }
  }
})
