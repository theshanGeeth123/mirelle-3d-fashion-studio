import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs'
const button = (p: Page, n: string, s = 'body') =>
  p.locator(s).getByRole('button', { name: n, exact: true }).first()
const click = (p: Page, n: string, s = 'body') => button(p, n, s).click()
const snap = async (p: Page, n: string) => {
  const dir = process.env.CAPTURE_DIR || 'test-results/shots'
  mkdirSync(dir, { recursive: true })
  await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
  })
  await p.screenshot({ path: dir + '/' + n + '.jpg', quality: 96, timeout: 120000 })
}
const errors = (p: Page) => {
  const a: string[] = []
  p.on('pageerror', (e) => a.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') a.push(m.text().slice(0, 320))
  })
  return a
}
async function start(p: Page) {
  if (process.env.TEST_PORTABLE) await p.context().setOffline(true)
  else if (process.env.DIST_TEST) {
    await p.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== 'https://fitting.test') return route.abort()
      const path = 'dist' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname))
      return existsSync(path) && !path.includes('..') ? route.fulfill({ path }) : route.abort()
    })
  }
  await p.goto(process.env.TEST_PORTABLE ? '' : '/')
  const c = p.locator('canvas[data-status]')
  await expect(c).toHaveAttribute('data-status', 'ready', { timeout: 105000 })
  return c
}
const d = 'dialog.outfitLab[open]'
test('Standalone garment, finishes, saved designs, preview and undo', async ({ page: p }) => {
  const issues = errors(p),
    c = await start(p)
  await expect(p.locator('.grid.portraits .tile')).toHaveCount(96)
  await expect(p.getByText('Photo Studio', { exact: true })).toHaveCount(0)
  await snap(p, '01-Studio')
  await click(p, '60 years')
  await expect(c).toHaveAttribute('data-age', '60')
  await click(p, '23 years')
  await expect(c).toHaveAttribute('data-age', '23')
  const old = await c.getAttribute('data-outfit')
  await click(p, 'Outfit Lab', 'header')
  const v = p.locator(d + ' canvas')
  await expect(v).toHaveAttribute('data-mode', 'Outfit')
  await expect(p.locator('.rackCard').first()).toBeVisible()
  expect(
    await p
      .locator('.rackCard')
      .first()
      .evaluate((e) => e.scrollHeight - e.clientHeight),
  ).toBeLessThan(2)
  await p.getByLabel('Browse collection').selectOption('Runway')
  await click(p, 'Cabernet', '.rackGrid')
  await click(p, 'Replace outfit', d)
  await expect(v).toHaveAttribute('data-mode', 'Outfit')
  await click(p, 'Piece', '.labMode')
  await expect(v).toHaveAttribute('data-piece', 'sheath')
  await expect(v).toHaveAttribute('data-mode', 'Piece')
  await click(p, 'Mini', '.labPanel')
  await click(p, 'Pearls', '.labPanel')
  await expect(v).toHaveAttribute('data-finish', 'Pearls')
  await snap(p, '02-Garment')
  await click(p, 'Undo design edit', d)
  await expect(v).toHaveAttribute('data-finish', 'Gilt')
  await click(p, 'Redo design edit', d)
  await expect(v).toHaveAttribute('data-finish', 'Pearls')
  const photo = p.waitForEvent('download')
  await click(p, 'Export preview PNG', d)
  expect((await photo).suggestedFilename()).toMatch(/png$/i)
  await click(p, 'Try on', '.labMode')
  await expect(v).toHaveAttribute('data-mode', 'Try on')
  await expect(c).toHaveAttribute('data-outfit', old!)
  await snap(p, '03-Try-on')
  await click(p, 'Save design', d)
  await expect(p.locator('.savedLab')).toHaveCount(1)
  const download = p.waitForEvent('download')
  await click(p, 'Download outfit', d)
  const saved = await download
  expect(saved.suggestedFilename()).toMatch(/json$/i)
  await click(p, 'Apply to model', d)
  await expect(p.locator(d)).toHaveCount(0)
  await expect(c).toHaveAttribute('data-outfit', 'sheath')
  await expect(c).toHaveAttribute('data-age', '23')
  await click(p, 'Undo', 'header')
  await expect(c).toHaveAttribute('data-outfit', old!)
  await click(p, 'Collections', '.suite')
  await click(p, 'Runway', '.suite')
  await expect(p.locator('.runwayCards>button')).toHaveCount(12)
  await click(p, 'Fuchsia duo', '.runwayCards')
  await expect(c).toHaveAttribute('data-outfit', /skirt/)
  await snap(p, '04-Runway')
  await click(p, 'Next model in outfit', '.suite')
  await expect(c).toHaveAttribute('data-model', '61')
  await expect(c).toHaveAttribute('data-outfit', /skirt/)
  await click(p, 'Outfit Lab', 'header')
  await p.getByLabel('Outfit JSON').setInputFiles(await saved.path())
  await expect(v).toHaveAttribute('data-finish', 'Pearls')
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-outfit', 'sheath')
  expect(issues).toEqual([])
})
test('Sri Lankan uniform, adjustable hosiery and fitting', async ({ page: p }) => {
  const issues = errors(p),
    c = await start(p)
  await click(p, 'Outfit Lab', 'header')
  const v = p.locator(d + ' canvas')
  await p.getByLabel('Browse collection').selectOption('Sri Lanka')
  await click(p, 'Maroon house', '.rackGrid')
  await click(p, 'Replace outfit', d)
  await expect(v).toHaveAttribute('data-piece', 'college')
  await click(p, 'Piece', '.labMode')
  await click(p, 'Below knee', '.labPanel')
  await click(p, 'Piping', '.labPanel')
  await expect(v).toHaveAttribute('data-finish', 'Piping')
  await expect(button(p, 'Mini', '.labPanel')).toBeVisible()
  await click(p, 'Mini', '.labPanel')
  await click(p, 'Slim', '.labPanel')
  await snap(p, '05-Tailoring')
  await click(p, 'Socks', '.quickAdd')
  await click(p, 'Argyle socks', '.rackGrid')
  await click(p, 'Replace', '.labConfirm')
  await click(p, 'Knee', '.labPanel')
  await expect(v).toHaveAttribute('data-piece', 'argyle')
  await expect(v).toHaveAttribute('data-mode', 'Piece')
  await snap(p, '06-Hosiery')
  await click(p, 'Try on', '.labMode')
  await expect(v).toHaveAttribute('data-mode', 'Try on')
  await snap(p, '07-School')
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-outfit', 'college')
  await expect(c).toHaveAttribute('data-socks', 'argyle')
  expect(issues).toEqual([])
})
test('Compact layout and discard', async ({ page: p }) => {
  const issues = errors(p)
  await p.setViewportSize({ width: 390, height: 844 })
  const c = await start(p),
    old = await c.getAttribute('data-outfit')
  await snap(p, '08-Compact')
  await click(p, 'Outfit Lab', 'header')
  await click(p, 'Browse', '.labSwitch')
  await p.getByLabel('Browse collection').selectOption('Runway')
  await click(p, 'Moonlit', '.rackGrid')
  await click(p, 'Replace outfit', d)
  const v = p.locator(d + ' canvas')
  await expect(v).toHaveAttribute('data-mode', 'Outfit')
  await click(p, 'Piece', '.labMode')
  await expect(v).toHaveAttribute('data-mode', 'Piece')
  await snap(p, '09-Compact-Lab')
  expect(await p.locator(d).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  await click(p, 'Close Outfit Lab', d)
  await click(p, 'Discard', '.labConfirm')
  await expect(p.locator(d)).toHaveCount(0)
  await expect(c).toHaveAttribute('data-outfit', old!)
  expect(issues).toEqual([])
})

test('3D compatibility mode can render, turn and refit without GPU support', async ({ page: p }) => {
  const issues = errors(p)
  await p.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...args: any[]) {
      if (k === 'webgl2') return null
      return Reflect.apply(orig, this, [k, ...args])
    } as typeof orig
  })
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'software')
  await snap(p, '10-Compatibility')
  await click(p, 'Outfit Lab', 'header')
  const v = p.locator(d + ' canvas')
  await expect(v).toHaveAttribute('data-mode', 'Outfit')
  await p.getByLabel('Browse collection').selectOption('Runway')
  await click(p, 'Jade silk', '.rackGrid')
  await click(p, 'Replace outfit', d)
  await click(p, 'Piece', '.labMode')
  await expect(v).toHaveAttribute('data-mode', 'Piece')
  await expect(v).toHaveAttribute('data-piece', 'gown')
  const shot = await v.screenshot()
  await click(p, 'Back', '.labOrbit')
  await p.waitForFunction(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
  )
  expect(shot.equals(await v.screenshot())).toBe(false)
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-color', '#006660')
  expect(issues).toEqual([])
})

async function compatible(p: Page) {
  await p.addInitScript(() => {
    const old = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...args: any[]) {
      return k === 'webgl2' ? null : Reflect.apply(old, this, [k, ...args])
    } as typeof old
  })
}
test('Outfit first, save a piece, merge footwear, two models, reload, apply, undo, redo', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const example = JSON.parse(readFileSync('examples/Maroon-house.json', 'utf8')).frame.look.wear
  const old = JSON.stringify([
    {
      name: 'v6 copy',
      id: 'oldId',
      json: JSON.stringify({ format: 'maison.outfit', version: 2, wear: example }),
    },
  ])
  await p.addInitScript((raw) => localStorage.setItem('maison.patterns.v6', raw), old)
  const c = await start(p)
  const testmodel = await c.getAttribute('data-model'),
    prior = await c.getAttribute('data-outfit')
  const cv = p.locator('.product canvas')
  const fit = async (k: string, mode = 'Outfit') => {
    await expect(cv).toHaveAttribute('data-mode', mode)
    await expect(cv).toHaveAttribute('data-piece', k)
    await expect(button(p, 'Apply to model', d)).toBeEnabled()
  }
  const cat = async (n: string) => p.getByLabel('Browse collection').selectOption(n)
  const card = (n: string) => click(p, n, '.rackGrid')
  await click(p, 'Outfit Lab', 'header')
  await click(p, 'New outfit', d)
  await expect(button(p, 'Apply to model', d)).toBeDisabled()
  await cat('Socks')
  await card('Argyle socks')
  await fit('argyle')
  await click(p, 'Knee', '.labPanel')
  await click(p, 'Save piece', d)
  await expect(p.locator('.savedLab')).toHaveCount(1)
  await cat('Shoes')
  await card('Penny loafers')
  await fit('loafers')
  await cat('Sri Lanka')
  await card('Maroon house')
  await click(p, 'Merge compatible pieces', d)
  await fit('college')
  await click(p, 'Short', '.labPanel')
  await click(p, 'Tailored', '.labPanel')
  await cat('Bag')
  await card('Bag')
  await fit('Bag')
  await click(p, 'Contents · 5', '.panelTabs')
  await click(p, 'Edit Club tie', d)
  await click(p, 'Silk tie', '.labPanel')
  await fit('Tie')
  await click(p, 'Contents · 5', '.panelTabs')
  await click(p, 'Hide Penny loafers', d)
  await expect(p.getByText('Show all · 1 hidden')).toBeVisible()
  await click(p, 'Show all · 1 hidden', d)
  await click(p, 'Edit Argyle socks', d)
  await click(p, 'Piece', '.labMode')
  await fit('argyle', 'Piece')
  await click(p, 'Save design', d)
  await expect(p.locator('.savedLab')).toHaveCount(2)
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('maison.patterns.v7')!)[0])
  expect(saved.photo).toMatch(/^data:image\/webp/)
  expect(saved.design.items.map((v: any) => v.id).sort()).toEqual([
    'Bag',
    'Tie',
    'argyle',
    'college',
    'loafers',
  ])
  expect(saved.design.items.find((v: any) => v.id === 'college').finish.lengthCm).toBe(39)
  expect(await p.evaluate(() => localStorage.getItem('maison.patterns.v6'))).toBe(old)
  await click(p, 'Try on', '.labMode')
  await p.getByLabel('Preview model', { exact: true }).selectOption('8')
  await fit('argyle', 'Try on')
  await click(p, 'Hair tuck', '.poseGrid')
  await expect(c).toHaveAttribute('data-model', testmodel!)
  await expect(c).toHaveAttribute('data-outfit', prior!)
  await click(p, 'Close Outfit Lab', d)
  await expect(button(p, 'Undo', 'header')).toBeDisabled()
  await p.reload()
  await expect(c).toHaveAttribute('data-status', 'ready', { timeout: 150000 })
  await click(p, 'Outfit Lab', 'header')
  await click(p, 'Open saved design', d)
  await p.locator('.savedLab button').first().click()
  await expect(button(p, 'Apply to model', d)).toBeEnabled()
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-outfit', 'college')
  await expect(c).toHaveAttribute('data-shoes', 'loafers')
  await expect(c).toHaveAttribute('data-tie', 'Silk tie')
  await click(p, 'Undo', 'header')
  await expect(c).toHaveAttribute('data-outfit', prior!)
  await click(p, 'Redo', 'header')
  await expect(c).toHaveAttribute('data-outfit', 'college')
  await expect(c).toHaveAttribute('data-model', testmodel!)
  expect(issues).toEqual([])
})
test('Layout matrix and thirty reversible sessions', async ({ page: p }) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  await click(p, 'Outfit Lab', 'header')
  for (const [w, h] of [
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ])
    for (const scale of [1, 1.25]) {
      if (w === 390 && scale > 1) continue
      await p.setViewportSize({ width: Math.round(w / scale), height: Math.round(h / scale) })
      await expect(button(p, 'Apply to model', d)).toBeInViewport()
      const r = await p.locator('.product canvas').boundingBox()
      expect(r!.width).toBeGreaterThan(270)
      expect(r!.height).toBeGreaterThan(170)
      expect(await p.locator(d).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThan(2)
    }
  await p.setViewportSize({ width: 1050, height: 670 })
  await click(p, 'Close Outfit Lab', d)
  await click(p, 'Toggle theme', 'nav')
  await click(p, 'Toggle theme', 'nav')
  for (let j = 0; j < 30; j++) {
    await click(p, 'Outfit Lab', 'header')
    if (j % 5 === 0) {
      await expect(p.locator('.product canvas')).toHaveAttribute('data-mode', 'Outfit')
      await click(p, 'Back', '.labOrbit')
    }
    await click(p, 'Close Outfit Lab', d)
    await expect(p.locator(d)).toHaveCount(0)
  }
  await expect(c).toHaveAttribute('data-status', 'ready')
  expect(issues).toEqual([])
})

test('From Maroon house, replace cuffs and footwear, set trims, recover the design and pause motion', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const main = await start(p)
  const active = await main.getAttribute('data-model')
  const old = await main.getAttribute('data-outfit')
  const cat = async (n: string) => p.getByLabel('Browse collection').selectOption(n)
  const add = async (n: string) => click(p, n, '.rackGrid')
  const assembly = async (id: string) => {
    await expect(p.locator('.product canvas')).toHaveAttribute('data-mode', 'Outfit')
    await expect(p.locator('.product canvas')).toHaveAttribute('data-piece', id)
    await expect(button(p, 'Apply to model', d)).toBeEnabled()
  }
  await click(p, 'Outfit Lab', 'header')
  await cat('Sri Lanka')
  await add('Maroon house')
  await click(p, 'Replace outfit', d)
  await assembly('college')
  await cat('Socks')
  await add('Argyle socks')
  await click(p, 'Replace', '.labConfirm')
  await click(p, 'Knee', '.labPanel')
  await p.getByText('Knit & cuff', { exact: true }).click()
  await p.getByLabel('Stripe color hex', { exact: true }).fill('#723549')
  await assembly('argyle')
  await cat('Shoes')
  await add('Penny loafers')
  await click(p, 'Replace', '.labConfirm')
  await assembly('loafers')
  await cat('Bag')
  await add('Bag')
  await assembly('Bag')
  await click(p, 'Contents · 5', '.panelTabs')
  await click(p, 'Edit Club tie', d)
  await click(p, 'Silk tie', '.labPanel')
  await assembly('Tie')
  await click(p, 'Contents · 5', '.panelTabs')
  await expect(p.locator('.layers7>div')).toHaveCount(5)
  await snap(p, '11-Five-layers')
  const saved = p.waitForEvent('download')
  await click(p, 'Download outfit', d)
  const raw = readFileSync(await (await saved).path(), 'utf8')
  const o = JSON.parse(raw)
  expect(o.items.find((i: { id: string }) => i.id === 'argyle').finish.trim).toBe('#723549')
  expect(o.items.map((i: { id: string }) => i.id).sort()).toEqual([
    'Bag',
    'Tie',
    'argyle',
    'college',
    'loafers',
  ])
  expect(o.items.find((i: { id: string }) => i.id === 'Tie').attachment).toBe('Silk tie')
  for (const key of ['faceMap', 'model', 'age', 'hair', 'stage', 'pose', 'camera', 'shapeProfile'])
    expect(Object.hasOwn(o, key)).toBeFalsy()
  await p.getByLabel('Outfit JSON').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"maison.outfit","version":3}'),
  })
  await expect(p.locator('.layers7>div')).toHaveCount(5)
  await click(p, 'Try on', '.labMode')
  await expect(p.locator('.product canvas')).toHaveAttribute('data-mode', 'Try on')
  await click(p, 'Walk and stop', '.poseGrid')
  await click(p, 'Play', '.posing')
  await p.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  await click(p, 'Pause', '.posing')
  await expect
    .poll(async () => Number(await p.getByLabel('Timeline (%) value', { exact: true }).inputValue()))
    .toBeGreaterThan(0)
  await click(p, 'Close Outfit Lab', d)
  await click(p, 'Discard', '.labConfirm')
  await expect(main).toHaveAttribute('data-model', active!)
  await expect(main).toHaveAttribute('data-outfit', old!)
  await expect(button(p, 'Undo', 'header')).toBeDisabled()
  expect(issues).toEqual([])
})

test('New portraits, shoe controls, socks, history and an independent draft', async ({ page: p }) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  const cast = p.locator('.grid.portraits .tile')
  await expect(c).toHaveAttribute('data-model', '66')
  await expect(cast).toHaveCount(96)
  const filter = async (n: string, count: number) => {
    await p.locator('.castRange button').filter({ hasText: n }).click()
    await expect(cast).toHaveCount(count)
  }
  await filter('Sri Lanka', 90)
  await filter('Originals', 6)
  await filter('New', 6)
  await click(p, 'Thivya', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '95')
  await filter('All', 96)
  await click(p, 'Portrait', '.faceViews')
  await click(p, 'Dilki', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '41')
  await click(p, '¾ view', '.faceViews')
  await click(p, 'Profile', '.faceViews')
  await click(p, 'Full body', '.faceViews')
  const setShoes = async (s: string) => await expect(c).toHaveAttribute('data-shoes', s)
  const original = (await c.getAttribute('data-shoes'))!
  expect(original).not.toBe('bare')
  await click(p, 'Remove shoes', '.footQuick')
  await setShoes('bare')
  await click(p, 'Restore shoes', '.footQuick')
  await setShoes(original)
  await click(p, 'Shoes', '.views')
  await expect(p.locator('.footwear .tile')).toHaveCount(9)
  await click(p, 'Penny loafers', '.footwear')
  await setShoes('loafers')
  await click(p, 'Socks', 'aside .choices')
  await click(p, 'Argyle socks', '.grid.wears')
  await expect(c).toHaveAttribute('data-socks', 'argyle')
  await click(p, 'Remove shoes', '.pairPanel')
  await setShoes('bare')
  await expect(c).toHaveAttribute('data-socks', 'argyle')
  await click(p, 'Undo', 'header')
  await setShoes('loafers')
  await click(p, 'Redo', 'header')
  await setShoes('bare')
  await p.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem('maison.session.v2') || '{}')?.frame?.look?.wear?.previousShoes ===
      'loafers',
  )
  await p.reload()
  await expect(c).toHaveAttribute('data-status', 'ready')
  await setShoes('bare')
  await click(p, 'Restore shoes', '.footQuick')
  await setShoes('loafers')
  await click(p, 'Outfit Lab', 'header')
  const v = p.locator(d + ' canvas')
  const labShoes = async (s: string) => {
    await expect(v).toHaveAttribute('data-shoes', s)
    await expect(button(p, 'Apply to model', d)).toBeEnabled()
  }
  await labShoes('loafers')
  await click(p, 'Remove shoes', '.draftPair')
  await labShoes('bare')
  await setShoes('loafers')
  await click(p, 'Undo design edit', d)
  await labShoes('loafers')
  await click(p, 'Redo design edit', d)
  await labShoes('bare')
  await click(p, 'Restore shoes', '.draftPair')
  await labShoes('loafers')
  await click(p, 'Browse shoes', '.draftPair')
  await click(p, 'No shoes', '.rackGrid')
  await labShoes('bare')
  await click(p, 'Add shoes', '.draftPair')
  await click(p, 'Court trainers', '.rackGrid')
  await labShoes('trainers')
  await p.locator('.panelTabs button').filter({ hasText: 'Contents' }).click()
  await click(p, 'Remove shoes', '.draftPair')
  await labShoes('bare')
  await setShoes('loafers')
  await click(p, 'Apply to model', d)
  await setShoes('bare')
  await expect(c).toHaveAttribute('data-socks', 'argyle')
  await click(p, 'Restore shoes', '.pairPanel')
  await setShoes('trainers')
  await expect(c).toHaveAttribute('data-model', '41')
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, 'Shoes', '.views')
  await expect(button(p, 'Remove shoes', '.pairPanel')).toBeInViewport()
  await click(p, 'Remove shoes', '.pairPanel')
  await setShoes('bare')
  await snap(p, 'Mobile-shoes')
  await click(p, 'No shoes', '.footwear')
  await click(p, 'Ballet flats', '.footwear')
  await setShoes('flats')
  await expect(c).toHaveAttribute('data-socks', 'argyle')
  expect(issues).toEqual([])
})

test('WebGL portrait views and live shoes in the studio', async ({ page: p }) => {
  const issues = errors(p)
  const c = await start(p)
  await expect(c).not.toHaveAttribute('data-renderer', 'software')
  await expect(p.locator('.grid.portraits .tile')).toHaveCount(96)
  await p.waitForFunction(() =>
    [...document.querySelectorAll<HTMLImageElement>('.portraits img')].every(
      (i) => i.complete && i.naturalWidth,
    ),
  )
  await snap(p, 'Studio')
  await expect.poll(async () => Number(await c.getAttribute('data-faces'))).toBeGreaterThan(145000)
  await click(p, 'Open actions', '.suite')
  await click(p, 'Show the fit', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Show the fit')
  const timeline = p.getByLabel('Timeline (%) value', { exact: true })
  await timeline.fill('43')
  await timeline.press('Enter')
  await expect(c).toHaveAttribute('data-timeline', '43')
  await snap(p, 'Actions')
  await click(p, 'All 59', '.actionTabs')
  await click(p, 'Relaxed', '.poseGrid')
  await click(p, 'My Avatar', 'nav')
  await p.locator('.castRange button').filter({ hasText: 'Sri Lanka' }).click()
  await click(p, 'Portrait', '.faceViews')
  await expect(p.locator('.views .picked')).toHaveCount(0)
  await snap(p, 'Portrait')
  await click(p, 'Nethmi', '.portraits')
  await expect(c).toHaveAttribute('data-model', '31')
  await click(p, '¾ view', '.faceViews')
  await snap(p, 'Three-quarter')
  await click(p, 'Keep outfit', 'aside')
  await click(p, 'Dewmi', '.portraits')
  await expect(c).toHaveAttribute('data-model', '36')
  await click(p, 'Profile', '.faceViews')
  await snap(p, 'Profile')
  await click(p, 'Choose shoes', '.footQuick')
  await expect(p.locator('.footwear .tile')).toHaveCount(9)
  await click(p, 'Remove shoes', '.pairPanel')
  await expect(c).toHaveAttribute('data-shoes', 'bare')
  await snap(p, 'Feet')
  await click(p, 'Restore shoes', '.pairPanel')
  await expect(c).not.toHaveAttribute('data-shoes', 'bare')
  await click(p, 'Penny loafers', '.footwear')
  await expect(c).toHaveAttribute('data-shoes', 'loafers')
  await snap(p, 'Shoes')
  expect(issues).toEqual([])
})

test('Dressing room edits, quick pairs, over-shoulder hair and independent collections', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-model', '66')
  await click(p, 'Quick shoe picker', '.footQuick')
  await expect(p.locator('.shoeTray > div > button')).toHaveCount(9)
  await snap(p, 'Quick-pairs')
  await click(p, 'Penny loafers', '.shoeTray')
  await expect(c).toHaveAttribute('data-shoes', 'loafers')
  await click(p, 'Remove shoes', '.footQuick')
  await click(p, 'Collections', '.suite')
  await click(p, 'Nurse edit', '.editJump')
  await p.getByLabel('Keep footwear when switching looks').check()
  await expect(p.locator('.capsuleCards>button')).toHaveCount(6)
  await p.locator('.capsuleCards>button').nth(3).click()
  await expect(c).toHaveAttribute('data-outfit', 'ward')
  await expect(c).toHaveAttribute('data-shoes', 'bare')
  await expect(c).toHaveAttribute('data-stockings', 'diamond')
  await click(p, 'Restore shoes', '.pairPanel')
  await expect(c).toHaveAttribute('data-shoes', 'loafers')
  await click(p, 'Collections', '.suite')
  await click(p, 'Stocking looks', '.editJump')
  await expect(p.locator('.capsuleCards>button')).toHaveCount(12)
  await p.locator('.capsuleCards>button').nth(3).click()
  await expect(c).toHaveAttribute('data-outfit', 'day')
  await expect(c).toHaveAttribute('data-stockings', 'opaque')
  await expect(c).toHaveAttribute('data-shoes', 'loafers')
  const old = await c.getAttribute('data-face-key')
  await click(p, 'Face', 'nav')
  await click(p, 'High cheekbones', '.finishStudio')
  await expect(c).toHaveAttribute('data-face-key', /^-3,/)
  await click(p, 'Restore model shape', '.finishStudio')
  await expect(c).toHaveAttribute('data-face-key', old!)
  await click(p, 'Hair', 'nav')
  await click(p, 'Both shoulders', 'aside')
  await click(p, 'Rear', 'aside .faceViews')
  await click(p, 'Outfit Lab', 'header')
  await p.getByLabel('Browse collection').selectOption('Nurse edit')
  await click(p, 'Porcelain', '.rackGrid')
  await click(p, 'Replace outfit', d)
  await expect(button(p, 'Apply to model', d)).toBeEnabled()
  await expect(c).toHaveAttribute('data-outfit', 'day')
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-outfit', 'ward')
  await expect(c).toHaveAttribute('data-shoes', 'heels')
  await click(p, 'Undo', 'header')
  await expect(c).toHaveAttribute('data-outfit', 'day')
  await expect(issues).toEqual([])
})

test('Camera and action sequencer', async ({ page: p }) => {
  await compatible(p)
  const issues = errors(p),
    c = await start(p)
  const cam = async () => ((await c.getAttribute('data-camera')) || '').split(',').map(Number)
  const b = (await c.boundingBox())!,
    x = b.x + b.width * 0.5,
    y = b.y + 0.4 * b.height
  async function drag(dx: number, dy: number, button: 'left' | 'right' | 'middle' = 'left') {
    await p.mouse.move(x, y)
    await p.mouse.down({ button })
    await p.mouse.move(x + dx, y + dy, { steps: 4 })
    await p.mouse.up({ button })
  }
  const value = (i: number) => expect.poll(async () => (await cam())[i], { timeout: 18000 })
  await click(p, 'Reset camera', '.zoomstack')
  await value(0).toBe(0)
  await drag(134, 53)
  await value(0).toBeLessThan(-0.4)
  await value(1).toBeGreaterThan(0.012)
  await drag(60, -65, 'right')
  await value(3).toBeLessThan(-0.02)
  await value(4).toBeLessThan(-0.04)
  await p.mouse.move(x, y - 120)
  await p.mouse.wheel(0, -211)
  await value(2).toBeGreaterThan(1.2)
  await click(p, 'Pan mode', '.zoomstack')
  const cx = (await cam())[3]
  await drag(-45, 10)
  await value(3).toBeGreaterThan(cx + 0.01)
  await click(p, 'Zoom mode', '.zoomstack')
  await drag(0, -70)
  await value(2).toBeGreaterThan(1.7)
  await c.press('Home')
  await value(0).toBe(0)
  await value(2).toBe(1)
  await click(p, 'Orbit mode', '.zoomstack')
  await p.keyboard.down('Alt')
  await drag(134, 53)
  await p.keyboard.up('Alt')
  await value(0).toBeLessThan(-0.09)
  await value(0).toBeGreaterThan(-0.33)
  await click(p, 'Reset camera', '.zoomstack')
  await value(0).toBe(0)
  await click(p, 'Open actions', '.suite')
  await expect(p.locator('.poseGrid>div')).toHaveCount(13)
  await click(p, 'Wave hello', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Wave hello')
  await click(p, 'Play', '.posing')
  await expect.poll(async () => Number(await c.getAttribute('data-timeline'))).toBeGreaterThan(0)
  await click(p, 'Pause', '.posing')
  await click(p, 'Add to sequence', '.sequence')
  await expect(p.locator('.queued')).toHaveCount(4)
  await click(p, 'Move action 4 up', '.sequence')
  await expect(p.locator('.queued').nth(2)).toContainText('Wave hello')
  await click(p, 'Clear list', '.sequence')
  for (const action of ['Hand to hip', 'Wave hello']) {
    await click(p, action, '.poseGrid')
    await click(p, 'Add to sequence', '.sequence')
  }
  await p.locator('.seqFoot input').check()
  await click(p, 'Play sequence', '.sequence')
  await expect(c).toHaveAttribute('data-action', 'Hand to hip')
  await expect(c).toHaveAttribute('data-action', 'Wave hello', { timeout: 80000 })
  await click(p, 'Stop sequence', '.sequence')
  await expect(button(p, 'Play', '.posing')).toBeVisible()
  await click(p, 'Mirror', '.posing')
  await expect(button(p, 'Mirror', '.posing')).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'All 59', '.actionTabs')
  await click(p, 'Actions 13', '.actionTabs')
  await click(p, 'Edit sequence', '.sequence')
  await expect(p.locator('.queued')).toHaveCount(2)
  await expect(p.locator('.queued').first()).toContainText('Hand to hip')
  expect(issues).toEqual([])
})

test('WebGL motion mode returns to full geometry after pausing an action', async ({ page: p }) => {
  await p.setViewportSize({ width: 1200, height: 716 })
  const issues = errors(p),
    c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  await click(p, 'Open actions', '.suite')
  await click(p, 'Motion', 'aside')
  await click(p, 'Runway turn', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Runway turn')
  await click(p, 'Play', '.posing')
  await expect.poll(async () => Number(await c.getAttribute('data-faces'))).toBeLessThan(80000)
  await expect.poll(async () => Number(await c.getAttribute('data-timeline'))).toBeGreaterThan(3)
  await click(p, 'Pause', '.posing')
  await expect.poll(async () => Number(await c.getAttribute('data-faces'))).toBeGreaterThan(160000)
  await snap(p, 'Turn')
  const bounds = (await c.boundingBox())!
  await p.mouse.move(bounds.x + bounds.width * 0.51, bounds.y + bounds.height * 0.28)
  await p.mouse.wheel(0, -174)
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2]))
    .toBeGreaterThan(1.2)
  await expect.poll(async () => Number(await c.getAttribute('data-faces'))).toBeGreaterThan(160000)
  await click(p, 'Reset camera', '.zoomstack')
  await expect.poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2])).toBe(1)
  expect(issues).toEqual([])
})

test('Tokyo outfits in the wardrobe, reversible separate outfit draft and application', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  await click(p, 'Collections', '.suite')
  await click(p, 'Tokyo', 'main')
  await expect(p.locator('.capsuleCards>button')).toHaveCount(12)
  await click(p, 'Setouchi', '.capsuleCards')
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt')
  await expect(c).toHaveAttribute('data-shoes', 'loafers')
  await snap(p, 'Tokyo')
  await click(p, 'Outfit Lab', 'header')
  await p.getByLabel('Browse collection').selectOption('Tokyo')
  await click(p, 'Aoyama', '.rackGrid')
  await click(p, 'Replace outfit', d)
  await expect(p.locator('.product canvas')).toHaveAttribute('data-piece', 'skirt')
  await expect(button(p, 'Apply to model', d)).toBeEnabled()
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt')
  await snap(p, 'Tokyo-Atelier')
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt,navy')
  await click(p, 'Undo', 'header')
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt')
  await expect(issues).toEqual([])
})

test('Body types support reversible blending, independent proportions and direct editing', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  const panel = p.locator('.shapeStudio')
  const input = (n: string) => p.getByLabel(n + ' value', { exact: true })
  const set = async (n: string, v: string) => {
    await input(n).fill(v)
    await input(n).press('Enter')
  }
  const stat = (at: number) => panel.locator('.fitStrip output').nth(at)
  await click(p, 'Body', 'nav')
  await expect(panel.locator('.formTiles img')).toHaveCount(8)
  await expect(stat(0)).toHaveAttribute('data-cm', /\d+/)
  await click(p, 'Hourglass', '.formTiles')
  await expect(c).toHaveAttribute('data-figure', /^49,43,40,-33,/)
  await expect(c).toHaveAttribute('data-outfit', 'sheath')
  await snap(p, 'Figure')
  const cm = await stat(1).getAttribute('data-cm')
  await click(p, 'Change measurement units', '.fitStrip')
  await expect(stat(1)).toHaveText((Number(cm) / 2.54).toFixed(1))
  await click(p, 'Change measurement units', '.fitStrip')
  await p.getByLabel('Blend strength').fill('50')
  await expect(c).toHaveAttribute('data-figure', /^25,22,22,-21,/)
  await click(p, 'Original', '.shapeStudio')
  await expect(c).toHaveAttribute('data-figure', '0,0,3,-9,0,0,0,0')
  const bust = await stat(0).innerText(),
    hips = await stat(2).innerText()
  await set('Bust size', '62')
  await expect(c).toHaveAttribute('data-figure', /^62,0,/)
  await expect(stat(0)).not.toHaveText(bust)
  await expect(stat(2)).toHaveText(hips)
  const result = await stat(0).innerText()
  await set('Glute size', '47')
  await expect(c).toHaveAttribute('data-figure', /^62,47,/)
  await expect(stat(2)).not.toHaveText(hips)
  await expect(stat(0)).toHaveText(result)
  await click(p, 'Undo', 'header')
  await expect(input('Glute size')).toHaveValue('0')
  await click(p, 'Redo', 'header')
  await expect(input('Glute size')).toHaveValue('47')
  await click(p, 'Side', '.shapeAngles')
  await expect
    .poll(async () => +((await c.getAttribute('data-camera'))?.split(',')[0] ?? 0))
    .toBeGreaterThan(1.42)
  await panel.locator('summary').click()
  await set('Hip curve', '25')
  await set('Glute height', '14')
  await set('Bust spacing', '12')
  await set('Bust height', '9')
  await expect(c).toHaveAttribute('data-figure', '62,47,3,-9,9,12,14,25')
  await click(p, 'Lock my proportions', 'aside')
  await expect(input('Glute size')).toBeDisabled()
  await click(p, 'Unlock', 'aside')
  await click(p, 'Edit on model', 'main')
  await button(p, 'Sculpt Bust size', 'main').press('ArrowLeft')
  await expect(c).toHaveAttribute('data-figure', /^59,47,/)
  await click(p, 'Hide points', 'main')
  await p.locator('aside [title="Reset Body"]').click()
  await expect(c).toHaveAttribute('data-figure', '0,0,3,-9,0,0,0,0')
  await expect(issues).toEqual([])
})

test('WebGL figure library and profile fit in a tailored dress', async ({ page: p }) => {
  const issues = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  await click(p, 'Body', 'nav')
  await click(p, 'Full curve', '.formTiles')
  await expect(c).toHaveAttribute('data-figure', /^49,37,36,28,/)
  await click(p, '¾ view', '.shapeAngles')
  await expect.poll(async () => +(await c.getAttribute('data-camera'))!.split(',')[0]).toBeLessThan(-0.52)
  await snap(p, 'Full-curve')
  await click(p, 'Pear', '.formTiles')
  await expect(c).toHaveAttribute('data-figure', /^-18,50,66,-7,/)
  await click(p, 'Side', '.shapeAngles')
  await expect.poll(async () => +(await c.getAttribute('data-camera'))!.split(',')[0]).toBeGreaterThan(1.46)
  await snap(p, 'Pear-profile')
  await expect(issues).toEqual([])
})

test('Compact shape editor fits a phone and keeps both local adjustments reachable', async ({ page: p }) => {
  await compatible(p)
  await p.setViewportSize({ width: 390, height: 844 })
  const issues = errors(p)
  const c = await start(p)
  await click(p, 'Body', 'nav')
  const panel = p.locator('.shapeStudio')
  await expect(panel.locator('.formTiles img')).toHaveCount(8)
  await click(p, 'Athletic', '.formTiles')
  await snap(p, 'Phone-shapes')
  await expect(panel.locator('button[aria-pressed="true"]').first()).toHaveText('Athletic')
  for (const [name, value] of [
    ['Bust size', '26'],
    ['Glute size', '31'],
  ]) {
    const field = panel.getByLabel(name + ' value', { exact: true })
    await field.fill(value)
    await field.press('Enter')
  }
  await expect(c).toHaveAttribute('data-figure', /^26,31,/)
  await panel.locator('summary').click()
  await expect(panel.getByLabel('Hip curve value', { exact: true })).toBeVisible()
  await snap(p, 'Phone-sliders')
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThan(2)
  expect(issues).toEqual([])
})

test('Maison 12 imports the sample portraits, altered silhouette and animated hair looks', async ({
  page: p,
}) => {
  const issues = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  for (const [path, label] of [
    ['01-Yasara-Portrait', 'Yasara'],
    ['02-Jade-Hour', 'Jade-fit'],
    ['03-Shoulder-Motion', 'Shoulder-motion'],
    ['04-Long-Layers', 'Long-layers'],
    ['05-Bob', 'Chamari'],
  ]) {
    const file = 'examples/Maison-12/' + path + '.json'
    const f = JSON.parse(readFileSync(file, 'utf8')).frame
    await p.getByLabel('Load look file', { exact: true }).setInputFiles(file)
    await expect(c).toHaveAttribute('data-status', 'ready')
    await expect(c).toHaveAttribute('data-model', String(f.look.id))
    await expect(c).toHaveAttribute('data-hair', f.look.hair)
    await expect(c).toHaveAttribute('data-action', f.stage.pose)
    await expect
      .poll(async () => {
        const actual = (await c.getAttribute('data-camera'))?.split(',').map(Number)
        return actual
          ? Math.max(Math.abs(actual[0] - f.camera.angle), Math.abs(actual[2] - f.camera.zoom))
          : 20
      })
      .toBeLessThan(0.025)
    await snap(p, label)
  }
  expect(issues).toEqual([])
})

test('Maison 13 imports the six registered faces and the full-body fitting', async ({ page: p }) => {
  const issues = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  for (const [path, label] of [
    ['01-Aheli', 'Aheli'],
    ['02-Dinuki', 'Dinuki'],
    ['03-Sinali', 'Sinali'],
    ['04-Roshana', 'Roshana'],
    ['05-Vinuli', 'Vinuli'],
    ['06-Nimesha', 'Nimesha'],
    ['07-Jade-hour', 'Jade hour'],
    ['08-Pearl-walk', 'Pearl walk'],
  ]) {
    const file = 'examples/Maison-13/' + path + '.json'
    const f = JSON.parse(readFileSync(file, 'utf8')).frame
    await p.getByLabel('Load look file', { exact: true }).setInputFiles(file)
    await expect(c).toHaveAttribute('data-status', 'ready')
    await expect(c).toHaveAttribute('data-model', String(f.look.id))
    await expect(c).toHaveAttribute('data-hair', f.look.hair)
    await expect(c).toHaveAttribute('data-action', f.stage.pose)
    await expect
      .poll(async () => {
        const actual = (await c.getAttribute('data-camera'))?.split(',').map(Number)
        return actual
          ? Math.max(Math.abs(actual[0] - f.camera.angle), Math.abs(actual[2] - f.camera.zoom))
          : 20
      })
      .toBeLessThan(0.025)
    await snap(p, label)
  }
  expect(issues).toEqual([])
})

test('Maison 14 portrait picker, camera and a reversible face variation without a GPU', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'software')
  await expect(c).toHaveAttribute('data-model', '66')
  await click(p, 'Create my avatar', 'aside')
  const choices = p.locator('.facestrip button')
  await expect(choices).toHaveCount(96)
  await expect(choices.first()).toHaveAttribute('title', 'Nehara')
  await expect(choices.nth(1)).toHaveAttribute('title', 'Senali')
  await click(p, 'Cancel', 'aside .well')
  await p.locator('.castRange button').filter({ hasText: 'New' }).click()
  const cast = p.locator('.grid.portraits .tile')
  await expect(cast).toHaveCount(6)
  await expect(cast.first()).toContainText('Senali')
  await p.locator('.castRange button').filter({ hasText: 'All' }).click()
  await click(p, 'Portrait', '.faceViews')
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2]))
    .toBeGreaterThan(5)
  await snap(p, 'Software-portrait')
  await click(p, 'Aadhira', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '67')
  await click(p, 'Nehara', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '66')
  await expect(c).toHaveAttribute('data-outfit', 'sheath')
  await click(p, 'Face', 'nav')
  const orig = await c.getAttribute('data-face-key')
  await click(p, 'Square', '.finishStudio')
  await expect(c).toHaveAttribute('data-face-key', /^34,/)
  await click(p, 'Vary features', '.finishStudio')
  await expect(c).not.toHaveAttribute('data-face-key', /^34,/)
  await click(p, 'Reset', '.insHead')
  await expect(c).toHaveAttribute('data-face-key', orig!)
  await expect(c).toHaveAttribute('data-outfit', 'sheath')
  await expect(c).toHaveAttribute('data-model', '66')
  expect(issues).toEqual([])
})

test('Maison 14 name and hair filters, eight table and eight floor poses', async ({ page: p }) => {
  await compatible(p)
  const issues = errors(p),
    c = await start(p)
  await snap(p, 'Welcome')
  const names = p.locator('.grid.portraits .tile')
  await p.getByLabel('Find model by name').fill('neha')
  await expect(names).toHaveCount(1)
  await p.getByLabel('Filter by hairstyle').selectOption('bun')
  await expect(names).toHaveCount(0)
  await click(p, 'Clear filters', '.sceneCaption')
  await expect(names).toHaveCount(96)
  await click(p, 'Table', '.settingJump')
  await expect(p.locator('.poseGrid .setTile')).toHaveCount(8)
  await click(p, 'Knees up', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Knees up')
  await snap(p, 'Table')
  await click(p, 'Floor', '.actionTabs')
  await expect(p.locator('.poseGrid .setTile')).toHaveCount(8)
  await click(p, 'Floor rest', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Floor rest')
  await snap(p, 'Floor')
  await click(p, 'Stand up', '.sceneCaption')
  await expect(c).toHaveAttribute('data-action', 'Relaxed')
  expect(issues).toEqual([])
})
test('Maison 14 local portrait, linked guides, regional preview, apply and undo', async ({ page: p }) => {
  await compatible(p)
  const issues = errors(p),
    c = await start(p)
  await click(p, 'Create my avatar', 'aside')
  await click(p, 'Use my photos', 'aside .well')
  const ref = p.locator('.reference')
  // Read the committed face before the upload starts the asynchronous preview.
  await expect(c).toHaveAttribute('data-face-key', /,/)
  const orig = await c.getAttribute('data-face-key')
  const length = p.getByRole('spinbutton', { name: 'Face length value', exact: true })
  const jaw = p.getByRole('spinbutton', { name: 'Jawline value', exact: true })
  const oldLength = await length.inputValue()
  const oldJaw = await jaw.inputValue()
  await ref.locator('input[type=file]').first().setInputFiles('public/previews/m66.webp')
  await expect(ref.locator('.photoPreview b')).toHaveText('Review your 3D face', { timeout: 85000 })
  await expect(c).toHaveAttribute('data-photo', 'mapped')
  await click(p, 'Cancel preview', '.reference')
  await expect(c).toHaveAttribute('data-photo', 'off')
  await expect(c).toHaveAttribute('data-face-key', orig!)
  await expect(button(p, 'Preview fit', '.reference')).toBeEnabled({ timeout: 85000 })
  await p.getByLabel('Use photo detail').uncheck()
  await click(p, 'Level eyes', '.reference')
  await p.getByLabel('Move paired guides together').check()
  await p.getByLabel('Selected feature').selectOption('16')
  await click(p, 'Nudge left', '.fineGuide')
  await snap(p, 'Photo')
  await click(p, 'Nose', '.regions')
  await p.getByLabel('Match strength').fill('68')
  await click(p, 'Preview fit', '.reference')
  await expect(c).toHaveAttribute('data-trial', 'preview')
  await click(p, 'Cancel preview', '.reference')
  await expect(c).not.toHaveAttribute('data-trial', 'preview')
  await expect(c).toHaveAttribute('data-face-key', orig!)
  await p.getByLabel('Use photo detail').check()
  await click(p, 'Preview fit', '.reference')
  await expect(c).toHaveAttribute('data-trial', 'preview')
  await snap(p, 'Preview')
  await click(p, 'Apply fit', '.reference')
  await expect(c).not.toHaveAttribute('data-trial', 'preview')
  // Face width and lip curve can round to the same values when
  // fitting this avatar to its own thumbnail. Check the rig controls
  // that change in this fixture and the committed texture independently.
  await expect(c).toHaveAttribute('data-photo', 'mapped')
  await expect(length).not.toHaveValue(oldLength)
  await expect(jaw).not.toHaveValue(oldJaw)
  await expect(button(p, 'Remove skin texture', 'aside')).toBeVisible()
  await click(p, 'Undo fit', '.reference')
  await expect(length).toHaveValue(oldLength)
  await expect(jaw).toHaveValue(oldJaw)
  await expect(c).toHaveAttribute('data-photo', 'off')
  await expect(c).toHaveAttribute('data-face-key', orig!)
  await expect(button(p, 'Remove skin texture', 'aside')).toHaveCount(0)
  expect(issues).toEqual([])
})

test('Maison 14 WebGL studio opens the new portrait, collections and floor cameras', async ({ page: p }) => {
  const issues = errors(p),
    c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  await click(p, 'Portrait', '.faceViews')
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2]))
    .toBeGreaterThan(5)
  await snap(p, 'WebGL-Portrait')
  await click(p, 'Collections', '.suite')
  await expect(button(p, 'Runway', '.miniCollections')).toBeVisible()
  await click(p, 'Evening', '.miniCollections')
  await expect(p.locator('.miniCollections')).toHaveCount(0)
  await click(p, 'Floor', '.settingJump')
  await click(p, 'Floor rest', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Floor rest')
  const confirmGreen = async () => {
    const fraction = await c.evaluate((element) => {
      const scene = element as HTMLCanvasElement
      const probe = document.createElement('canvas')
      probe.width = 180
      probe.height = 140
      const g = probe.getContext('2d')!
      g.drawImage(scene, 0, 0, 180, 140)
      const rgba = g.getImageData(0, 0, 180, 140).data
      let jade = 0
      for (let i = 0; i < rgba.length; i += 4) {
        const r = rgba[i],
          g = rgba[i + 1],
          b = rgba[i + 2]
        if (g > r + 16 && b > r + 8 && g > 35 && g > b) jade++
      }
      return jade / (180 * 140)
    })
    expect(fraction, 'Jade dress lost its material after the camera settled').toBeGreaterThan(0.011)
  }
  await snap(p, 'WebGL-Floor')
  await confirmGreen()
  await click(p, 'Table', '.settingJump')
  await click(p, 'Knees up', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Knees up')
  await snap(p, 'WebGL-Table')
  await confirmGreen()
  expect(issues).toEqual([])
})
test('Maison 14 phone portrait controls and pose tabs stay in the viewport', async ({ page: p }) => {
  await compatible(p)
  const issues = errors(p)
  await p.setViewportSize({ width: 393, height: 852 })
  const c = await start(p)
  await click(p, 'My Avatar', 'nav')
  await p.getByLabel('Find model by name').fill('Sahansa')
  await click(p, 'Sahansa', '.portraits')
  await expect(c).toHaveAttribute('data-model', '72')
  await click(p, 'Poses', 'nav')
  await click(p, 'Table', '.actionTabs')
  await click(p, 'Table stretch', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Table stretch')
  await snap(p, 'Phone')
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393)
  expect(issues).toEqual([])
})

test('Maison 15 local automatic 68-point photo projection follows the head in WebGL', async ({ page: p }) => {
  const issues = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  await click(p, 'Create my avatar', 'aside')
  await click(p, 'Use my photos', 'aside .well')
  const ref = p.locator('.reference')
  const requests: string[] = []
  p.on('request', (r) => {
    if (
      r.method() !== 'GET' ||
      (r.url().startsWith('http') &&
        !r.url().startsWith('https://fitting.test') &&
        !r.url().startsWith('http://127.0.0.1'))
    )
      requests.push(r.url().slice(0, 40))
  })
  await ref
    .locator('input[type=file]')
    .first()
    .setInputFiles(process.env.PORTRAIT_TEST || 'public/previews/m66.webp')
  await expect(c).toHaveAttribute('data-trial', 'preview')
  await expect(c).toHaveAttribute('data-photo', 'mapped')
  await expect(ref).toContainText('68 landmarks')
  await snap(p, 'PhotoPreview')
  await p.getByLabel('Show all 68 landmarks').check()
  await expect(ref.locator('.refBox svg g circle')).toHaveCount(68)
  await p.getByLabel('Show all 68 landmarks').uncheck()
  await click(p, 'Use this face', '.reference')
  await expect(c).not.toHaveAttribute('data-trial', 'preview')
  await expect(c).toHaveAttribute('data-photo', 'mapped')
  await click(p, 'Front', 'aside')
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2]))
    .toBeGreaterThan(5)
  await snap(p, 'Projection')
  await click(p, 'Three-quarter', 'aside')
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[0]))
    .toBeLessThan(-0.68)
  await snap(p, 'Quarter')
  await click(p, 'Front', 'aside')
  await click(p, 'Remove skin texture', 'aside')
  await expect(c).toHaveAttribute('data-photo', 'off')
  await snap(p, 'Shape')
  expect(issues).toEqual([])
  expect(requests).toEqual([])
})

test('Maison 16 WebGL quality levels, new cast and the return to full detail after fitting', async ({
  page: p,
}) => {
  const issues = errors(p),
    c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'webgl2')
  const select = p.getByLabel('Viewport quality')
  await expect(select).toBeVisible()
  const pixels = () => c.evaluate((el) => (el as HTMLCanvasElement).width / el.getBoundingClientRect().width)
  await p.locator('.castRange button').filter({ hasText: 'New' }).click()
  const tiles = p.locator('.grid.portraits .tile')
  await expect(tiles).toHaveCount(6)
  await click(p, 'Senali', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '90')
  await select.selectOption('Detail')
  await expect(c).toHaveAttribute('data-quality', 'Detail')
  await expect.poll(pixels).toBeGreaterThan(1.6)
  await snap(p, 'Maison16-Cast')
  await select.selectOption('Ultra')
  await expect(c).toHaveAttribute('data-quality', 'Ultra')
  await expect.poll(pixels).toBeGreaterThan(2)
  await expect(c).toHaveAttribute('data-reduced', 'false')
  await p.locator('.castRange button').filter({ hasText: 'All' }).click()
  await p.getByLabel('Find model by name').fill('Sachini')
  await click(p, 'Sachini', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '16')
  await click(p, 'Portrait', '.faceViews')
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2]))
    .toBeGreaterThan(5)
  await snap(p, 'Maison16-Portrait')
  await select.selectOption('Auto')
  await click(p, 'Fit', '.stage')
  await expect
    .poll(async () => Number((await c.getAttribute('data-camera'))?.split(',')[2]))
    .toBeLessThan(1.5)
  await expect(c).toHaveAttribute('data-quality', 'Auto')
  await expect.poll(pixels).toBeGreaterThan(1.17)
  await expect(c).toHaveAttribute('data-reduced', 'false')
  expect(issues).toEqual([])
})

test('Maison 16 offline examples restore the two faces, fitted sleeves, table and every new model', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p)
  const c = await start(p)
  const files = readdirSync('examples/Maison-16')
    .filter((n) => n.endsWith('.json'))
    .sort()
  expect(files).toHaveLength(10)
  for (const name of files) {
    const file = 'examples/Maison-16/' + name
    const f = JSON.parse(readFileSync(file, 'utf8')).frame
    await p.getByLabel('Load look file', { exact: true }).setInputFiles(file)
    await expect(c).toHaveAttribute('data-model', String(f.look.id))
    await expect(c).toHaveAttribute('data-outfit', f.look.wear.dress)
    await expect(c).toHaveAttribute('data-action', f.stage.pose)
    await expect(c).toHaveAttribute('data-status', 'ready')
    await expect
      .poll(async () => {
        const v = (await c.getAttribute('data-camera'))?.split(',').map(Number)
        if (!v) return 20
        return Math.max(Math.abs(Math.sin((v[0] - f.camera.angle) * 0.5)), Math.abs(v[2] - f.camera.zoom))
      })
      .toBeLessThan(0.025)
  }
  expect(issues).toEqual([])
})

test('Maison 22 creates a dress, paints a mirrored repeat and applies it to the active model', async ({
  page: p,
}) => {
  const errs = errors(p)
  const c = await start(p)
  const shot = async (n: string) => {
    if (process.env.CAPTURE_DIR) await snap(p, '22-' + n)
  }
  const dialog = '.outfitLab'
  const actor = await c.getAttribute('data-model')
  const old = await c.getAttribute('data-outfit')
  const apply = button(p, 'Apply to model', dialog)
  await expect(p.getByRole('button', { name: 'Boys', exact: true })).toHaveCount(0)
  await shot('studio')
  await click(p, 'Design a dress', 'header')
  const cv = p.locator('.product canvas')
  await expect(cv).toHaveAttribute('data-mode', 'Try on')
  await expect(cv).toHaveAttribute('data-model', actor!)
  await expect(apply).toBeEnabled()
  await shot('cut')
  await click(p, 'Ideas', '.dressEdit')
  await click(p, 'Lotus dusk', '.dressEdit')
  await click(p, 'Pleated', '.dressEdit')
  await expect(cv).toHaveAttribute('data-piece', 'day')
  await p.getByLabel('Dress name', { exact: true }).fill('Custom jade')
  await p.getByRole('slider', { name: 'Fold depth', exact: true }).fill('65')
  await click(p, 'Fabric', '.dressEdit')
  await p.getByLabel('Panel layout', { exact: true }).selectOption('Two tone')
  await p.getByLabel('Material', { exact: true }).selectOption('Crepe')
  await p.getByLabel('Hem edge', { exact: true }).selectOption('Scallop')
  await click(p, 'Stitch', '.dressEdit')
  await click(p, 'Draw a motif', '.dressEdit')
  await p.getByLabel('Placement', { exact: true }).selectOption('Skirt')
  await click(p, 'Clear', '.needle')
  for (const ij of ['2, 3', '3, 2', '4, 2', '5, 3', '6, 4', '3, 4']) await click(p, 'Stitch ' + ij, '.needle')
  await expect(p.locator('.threadGrid [aria-pressed="true"]')).toHaveCount(12)
  await expect(cv).toHaveAttribute('data-finish', 'Scallop')
  await expect(apply).toBeEnabled()
  await shot('stitch')
  const dl = p.waitForEvent('download')
  await click(p, 'Download outfit', dialog)
  const output = JSON.parse(readFileSync((await (await dl).path())!, 'utf8'))
  const item = output.items.find((i: { id: string }) => i.id === 'day')
  expect(item.finish.atelier.tile.split('1').length - 1).toEqual(12)
  expect(item.finish.atelier.depth).toEqual(65)
  expect(output.name).toBe('Custom jade')
  await click(p, 'Save design', dialog)
  await expect(apply).toBeEnabled()
  await apply.click()
  await expect(p.locator(dialog)).toHaveCount(0)
  await expect(c).toHaveAttribute('data-outfit', 'day')
  await expect(c).toHaveAttribute('data-model', actor!)
  await shot('applied')
  await click(p, 'Design a dress', 'header')
  await click(p, 'Stitch', '.dressEdit')
  await expect(p.locator('.threadGrid [aria-pressed="true"]')).toHaveCount(12)
  await click(p, 'Close Outfit Lab', dialog)
  await click(p, 'Undo', 'header')
  await expect(c).toHaveAttribute('data-outfit', old!)
  await click(p, 'Poses', 'nav')
  await expect(p.locator('.expressions')).toBeVisible()
  await expect(button(p, 'Yawn')).toHaveCount(0)
  await click(p, 'Hands together', '.movementGrid')
  await expect(button(p, 'Hands together', '.movementGrid')).toHaveAttribute('aria-pressed', 'true')
  await expect(c).toHaveAttribute('data-movement', 'Hands together')
  await click(p, 'Still', '.movementGrid')
  await expect(c).toHaveAttribute('data-movement', 'Still')
  expect(errs).toEqual([])
})

test('Maison 22 compatibility renderer can save and reload dress thread on a phone and on desktop', async ({
  page: p,
}) => {
  await compatible(p)
  const errs = errors(p)
  const c = await start(p)
  await expect(c).toHaveAttribute('data-renderer', 'software')
  const apply = button(p, 'Apply to model', d)
  const cv = p.locator('.product canvas')
  for (const [width, height] of [
    [1366, 768],
    [1152, 720],
    [390, 844],
    [360, 780],
  ]) {
    await p.setViewportSize({ width, height })
    await expect(button(p, 'Design a dress', 'header')).toBeVisible()
    const overflow = await p
      .locator('header')
      .first()
      .evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow, 'Studio header ' + width).toBeLessThanOrEqual(2)
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, 'Design a dress', 'header')
  await expect(apply).toBeEnabled()
  await expect(p.locator('.dressEdit')).toBeVisible()
  if (process.env.CAPTURE_DIR) await snap(p, '22-phone')
  const panel = p.locator('.labPanel')
  for (const page of ['Shape', 'Ideas', 'Fabric', 'Stitch']) {
    await click(p, page, '.dressEdit')
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth), page).toBeLessThanOrEqual(2)
  }
  await click(p, 'Draw a motif', '.dressEdit')
  await p.getByLabel('Placement', { exact: true }).selectOption('All over')
  await click(p, 'Clear', '.needle')
  await expect(apply).toBeEnabled()
  const plain = await cv.screenshot()
  await click(p, 'Stitch 2, 3', '.needle')
  await click(p, 'Stitch 4, 2', '.needle')
  await expect(apply).toBeEnabled()
  expect(plain.equals(await cv.screenshot())).toBe(false)
  await p.getByLabel('Dress name', { exact: true }).fill('Olive custom')
  await click(p, 'Save design', d)
  await expect(p.locator('.savedLab')).toHaveCount(1)
  await click(p, 'Close Outfit Lab', d)
  await p.setViewportSize({ width: 1440, height: 900 })
  await click(p, 'Outfit Lab', 'header')
  await click(p, 'Open saved design', d)
  await p.locator('.savedLab button').first().click()
  await expect(apply).toBeEnabled()
  await apply.click()
  await expect(p.locator(d)).toHaveCount(0)
  await expect(p.getByLabel('Look name', { exact: true })).toHaveValue('Olive custom')
  await click(p, 'Design a dress', 'header')
  await click(p, 'Stitch', '.dressEdit')
  await expect(p.locator('.threadGrid [aria-pressed="true"]')).toHaveCount(4)
  await expect(p.getByLabel('Placement', { exact: true })).toHaveValue('All over')
  expect(errs).toEqual([])
})

test('Maison 23 switches the collection, tries on a Tokyo set, then checks mat and table mirror controls', async ({
  page: p,
}) => {
  await compatible(p)
  const issues = errors(p),
    c = await start(p)
  await p.locator('.castRange button').filter({ hasText: 'New' }).click()
  await expect(p.locator('.grid.portraits .tile')).toHaveCount(6)
  await click(p, 'Senali', '.grid.portraits')
  await expect(c).toHaveAttribute('data-model', '90')
  await click(p, 'Collections', '.suite')
  await click(p, 'Sri Lanka', 'main')
  await click(p, 'School', '.islandSet')
  await expect(p.locator('.localDesigns>button')).toHaveCount(1)
  await click(p, 'Maroon house', '.localDesigns')
  await expect(c).toHaveAttribute('data-outfit', 'college')
  await snap(p, 'Sri-Lanka')
  await click(p, 'Browse Japanese uniforms', '.lankaInfo')
  await expect(p.locator('.capsuleCards>button')).toHaveCount(12)
  const badge = p.locator('.capsuleCards .newFabric').first()
  expect(
    await badge.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <
        el.parentElement!.querySelector('span')!.getBoundingClientRect().top,
    ),
  ).toBe(true)
  await click(p, 'Kamakura', '.capsuleCards')
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt')
  await snap(p, 'Tokyo-23')
  await click(p, 'Outfit Lab', 'header')
  await p.getByLabel('Browse collection').selectOption('Sri Lanka')
  await expect(p.locator('.rackGrid .rackCard')).toHaveCount(9)
  await p.getByLabel('Browse collection').selectOption('Tokyo')
  await expect(p.locator('.rackGrid .rackCard')).toHaveCount(12)
  await click(p, 'Kyoto', '.rackGrid')
  await click(p, 'Replace outfit', d)
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt')
  await click(p, 'Apply to model', d)
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt,blazer')
  await expect(c).toHaveAttribute('data-model', '90')
  await click(p, 'Poses', 'nav')
  await click(p, 'Floor', '.actionTabs')
  await click(p, 'Mat stretch', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Mat stretch')
  await click(p, 'Mirror', '.poseLine')
  await expect(button(p, 'Mirror', '.poseLine')).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'Table', '.actionTabs')
  await click(p, 'Table edge', '.poseGrid')
  await expect(c).toHaveAttribute('data-action', 'Table edge')
  await click(p, 'Stand up', '.sceneCaption')
  await expect(c).toHaveAttribute('data-action', 'Relaxed')
  await p
    .getByLabel('Load look file', { exact: true })
    .setInputFiles('examples/Maison-23/03-Kyoto.maison.json')
  await expect(c).toHaveAttribute('data-model', '92')
  await expect(c).toHaveAttribute('data-action', 'Mat stretch')
  await expect(c).toHaveAttribute('data-outfit', 'oxford,skirt,blazer')
  expect(issues).toEqual([])
})
