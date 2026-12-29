import { build } from 'vite'
import { pathToFileURL } from 'node:url'
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
const mode = process.argv.includes('--fit')
const output =
  process.env.PROOF_DIR ||
  (process.argv.includes('--expressions')
    ? 'test-results/expressions'
    : process.argv.includes('--angles')
      ? 'test-results/hair'
      : mode
        ? 'test-results/fit'
        : 'public/previews')
mkdirSync(output, { recursive: true })

// Use a self-contained snapshot of the assets so making a set of previews
// never starts a server or touches the running interactive studio.
const folder = mkdtempSync(tmpdir() + '/maison-')
const page = folder + '/portrait.html'
const files = {}
for (const name of readdirSync('public/assets')) {
  const path = './assets/' + name
  const mime = name.endsWith('.webp') ? 'image/webp' : 'model/gltf-binary'
  files[path] = 'data:' + mime + ';base64,' + readFileSync('public/assets/' + name).toString('base64')
}
const built = await build({
  configFile: false,
  base: './',
  publicDir: false,
  build: {
    write: false,
    rollupOptions: {
      input: 'tools/portrait.ts',
      output: { inlineDynamicImports: true, format: 'iife', name: 'ModelStudio' },
    },
  },
})
const script = built.output.find((s) => s.type === 'chunk').code
writeFileSync(
  page,
  '<!doctype html><meta charset="utf-8"><script>window.mirelleFiles=' +
    JSON.stringify(files) +
    '</script><script>' +
    script.replaceAll('</script', '<\\/script') +
    '</script>',
)
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: process.env.SOFTWARE_GL
      ? [
          '--enable-unsafe-swiftshader',
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--disable-dev-shm-usage',
          '--ignore-gpu-blocklist',
        ]
      : [],
  })
  const p = await browser.newPage({ viewport: { width: 440, height: 540 } })
  p.on('pageerror', (e) => console.error(e))
  p.on('console', (item) => {
    if (item.type() === 'error') console.error(item.text().slice(0, 1000))
  })
  await p.goto(pathToFileURL(page).href, { timeout: 90000 })
  await p.waitForFunction(() => !!window.capture)
  const all = await p.evaluate(() => window.ids)
  const subset = process.argv.slice(2).filter((s) => !s.startsWith('--'))
  const ids = subset.length ? subset : mode ? await p.evaluate(() => window.pieces) : all
  // The model picker displays compact portrait tiles. Keep the shadow
  // buffer proportional to the output, leaving exports at full resolution.
  if (!mode && ids.every((id) => /^(live-.*|seat-.*|(?:m|pose|tokyo)[0-9]+)$/.test(id)))
    await p.evaluate(() => {
      window.studio.key.shadow.mapSize.set(768, 768)
    })
  for (const id of ids) {
    if (
      !/^take-\d+$/.test(id) &&
      !id.startsWith('seat-') && !id.startsWith('dress-') &&
      !all.includes(id) &&
      !id.startsWith('live-') &&
      !/^mood-\d+-(Rest|Smile|Laugh)$/.test(id)
    )
      throw Error('Unknown item ' + id)
    async function outputFile(name, ...params) {
      const image = await p.evaluate((args) => window.capture(...args), [id, ...params])
      writeFileSync(output + '/' + name + '.webp', Buffer.from(image.split(',')[1], 'base64'))
      console.log(name)
    }
    if (process.argv.includes('--angles') && /^m\d+$/.test(id)) {
      for (const [name, angle] of [
        ['side', -1.23],
        ['back', 3.04],
      ])
        await outputFile(id + '-' + name, angle)
    } else if (!mode) await outputFile(id)
    else {
      const params = [
        'waist',
        'chest',
        'shoulders',
        'height',
        'hips',
        'headSize',
        'thigh',
        'build',
        'leg',
        'arm',
        'ankle',
        'footWidth',
        'footLength',
      ]
      for (const sign of [1, -1]) {
        const values = Object.fromEntries(params.map((k) => [k, sign * 100]))
        for (const [i, view] of [0, Math.PI / 2, Math.PI].entries()) {
          const pose = (i === 1) === (sign === 1) ? 'Walk' : 'Fitting'
          await outputFile(id + '-' + (sign > 0 ? 'high' : 'low') + '-' + i, view, pose, values)
        }
      }
    }
  }
} finally {
  await browser?.close()
  rmSync(folder, { recursive: true, force: true })
}
