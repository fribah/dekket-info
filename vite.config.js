import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { readdirSync, existsSync } from 'fs'

// Selskapssidene lages av scripts/lag-selskapssider.mjs før bygging
const selskapssider = existsSync(resolve(__dirname, 'selskaper'))
  ? Object.fromEntries(readdirSync(resolve(__dirname, 'selskaper')).filter((f) => f.endsWith('.html')).map((f) => ['selskap-' + f.replace('.html', ''), resolve(__dirname, 'selskaper', f)]))
  : {}

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        forsikringer: resolve(__dirname, 'forsikringer.html'),
        om: resolve(__dirname, 'om.html'),
        sjekk: resolve(__dirname, 'sjekk.html'),
        selskaper: resolve(__dirname, 'selskaper.html'),
        ...selskapssider,
        innboforsikring: resolve(__dirname, 'forsikringer/innboforsikring.html'),
        bilforsikring: resolve(__dirname, 'forsikringer/bilforsikring.html'),
        reiseforsikring: resolve(__dirname, 'forsikringer/reiseforsikring.html'),
        barneforsikring: resolve(__dirname, 'forsikringer/barneforsikring.html'),
        livsforsikring: resolve(__dirname, 'forsikringer/livsforsikring.html'),
        helseforsikring: resolve(__dirname, 'forsikringer/helseforsikring.html'),
        ulykkesforsikring: resolve(__dirname, 'forsikringer/ulykkesforsikring.html'),
        dyreforsikring: resolve(__dirname, 'forsikringer/dyreforsikring.html'),
        sykkelforsikring: resolve(__dirname, 'forsikringer/sykkelforsikring.html'),
      },
    },
  },
})
