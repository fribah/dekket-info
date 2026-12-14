import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import dekket from './scripts/vite-dekket.mjs'
import { resolve } from 'path'
import { readdirSync, existsSync } from 'fs'

// Selskapssidene lages av scripts/lag-selskapssider.mjs før bygging
const selskapssider = existsSync(resolve(__dirname, 'selskaper'))
  ? Object.fromEntries(readdirSync(resolve(__dirname, 'selskaper')).filter((f) => f.endsWith('.html')).map((f) => ['selskap-' + f.replace('.html', ''), resolve(__dirname, 'selskaper', f)]))
  : {}

const forsikringssider = Object.fromEntries(readdirSync(resolve(__dirname, 'forsikringer')).filter((f) => f.endsWith('.html')).map((f) => [f.replace('.html', ''), resolve(__dirname, 'forsikringer', f)]))

export default defineConfig({
  plugins: [react(), dekket()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        forsikringer: resolve(__dirname, 'forsikringer.html'),
        om: resolve(__dirname, 'om.html'),
        finnForsikringer: resolve(__dirname, 'finn-forsikringer.html'),
        ikkeFunnet: resolve(__dirname, '404.html'),
        selskaper: resolve(__dirname, 'selskaper.html'),
        ...selskapssider,
        ...forsikringssider,
      },
    },
  },
})
