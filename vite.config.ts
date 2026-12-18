import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // On Windows a watched folder cannot be renamed, which breaks Android builds while the dev server runs.
  server: { watch: { ignored: ['**/android/**'] } },
})
