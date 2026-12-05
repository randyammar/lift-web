import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@ds": path.resolve(import.meta.dirname, "./src/design-system"),
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  // maplibre-gl ships its own pre-bundled web worker; letting Vite's dependency pre-bundler re-process it
  // breaks the worker's module resolution and the basemap never paints (same fix as SEC_web).
  optimizeDeps: {
    exclude: ["maplibre-gl"],
  },
})
