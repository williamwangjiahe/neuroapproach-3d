import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          const path = id.replace(/\\/g, '/')
          if (path.includes('/node_modules/')) {
            if (/\/node_modules\/(react|react-dom|zustand|lucide-react|scheduler|use-sync-external-store)\//.test(path)) return 'react-vendor'
            if (path.includes('/node_modules/three/')) return 'three-core'
            if (/\/node_modules\/(@react-three\/(fiber|drei)|three-stdlib)\//.test(path)) return 'r3f-drei'
          } else if (path.includes('/src/data/')) return 'clinical-data'
        },
      },
    },
  },
  test: { environment: 'jsdom', testTimeout: 15000 },
})
