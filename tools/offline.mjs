import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync as read, writeFileSync as write, readdirSync as ls, mkdirSync } from 'node:fs'

import { materialise } from './quick-open.mjs'
const built = await build({
  configFile: false,
  publicDir: false,
  base: './',
  plugins: [react()],
  build: {
    write: false,
    assetsInlineLimit: 300000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      input: 'src/main.tsx',
      output: { inlineDynamicImports: true, format: 'iife', name: 'Mirelle' },
    },
  },
})
const script = built.output.find((s) => s.type === 'chunk').code
const css = built.output.find((s) => s.type === 'asset' && s.fileName.endsWith('css')).source
if (/url\((?!["']?data:)/.test(css)) throw Error('External font path in portable output')
const credits = ls('licenses')
  .map((f) => read('licenses/' + f, 'utf8'))
  .join('\n\n')
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>MIRÉLLE Maison 23.0 · 3D Studio & Outfit Lab</title><link rel="icon" href="data:image/svg+xml;base64,' +
  read('public/mark.svg').toString('base64') +
  '"><style>' +
  css +
  '</style></head><body><div id="root"></div><script>window.mirelleFiles=' +
  '/*ASSETS_EMBEDDED_HERE*/' +
  '</script><script>' +
  script.replace(/<\/script/gi, '<\\/script') +
  '</script><script type="text/plain" id="licenses">' +
  credits.replace(/<\/script/gi, '<\\/script') +
  '</script></body></html>'
mkdirSync('portable', { recursive: true })
write('portable/MIRELLE.runtime', html)
materialise()
