/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const { BASE_PATH = '/', API_URL = 'http://localhost:3001' } = process.env

export default defineConfig({
  base: BASE_PATH,
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': { target: API_URL, changeOrigin: true } },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    testTimeout: 30_000,
    setupFiles: ['./src/test/setup.ts'],
    css: { include: /\.css\?raw$/ },
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
