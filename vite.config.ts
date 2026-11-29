import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { youtubeHlsProxy } from './vite.hlsProxy'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), youtubeHlsProxy()],
  // Add base configuration for Netlify
  base: '/',
  // Optional: Optimize build
  build: {
    outDir: 'dist',
    sourcemap: false, // Disable sourcemaps for faster build
    rollupOptions: {
      output: {
        manualChunks: undefined, // Keep as single bundle
      }
    }
  },
})