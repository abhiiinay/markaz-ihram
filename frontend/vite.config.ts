/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Laravel's dev server (php artisan serve)
const laravel = 'http://127.0.0.1:8000'

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  // The built app is served by Laravel from public/spa
  base: command === 'build' ? '/spa/' : '/',
  build: {
    outDir: '../backend/public/spa',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // Libraries go in a few chunks of their own. They change less often than
        // the portal's code, so browsers keep them cached across updates.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 30 },
            { name: 'query', test: /node_modules[\\/]@tanstack[\\/]/, priority: 20 },
            { name: 'forms', test: /node_modules[\\/](zod|react-hook-form|@hookform)[\\/]/, priority: 20 },
            { name: 'ui', test: /node_modules[\\/](@base-ui|@floating-ui|lucide-react)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: laravel },
      '/sanctum': { target: laravel },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
}))