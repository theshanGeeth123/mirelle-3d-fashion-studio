import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 740000,
  expect: { timeout: 120000 },
  reporter: 'list',
  webServer:
    process.env.TEST_PORTABLE || process.env.DIST_TEST
      ? undefined
      : {
          command: 'npm run preview -- --host 127.0.0.1 --port 4182 --strictPort',
          url: 'http://127.0.0.1:4182',
          timeout: 40000,
        },
  use: {
    baseURL: process.env.TEST_PORTABLE
      ? new URL('./portable/MIRELLE-Maison.html', import.meta.url).href
      : process.env.DIST_TEST
        ? 'https://fitting.test'
        : 'http://127.0.0.1:4182',
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
    actionTimeout: 95000,
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: process.env.SOFTWARE_GL
        ? [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--disable-dev-shm-usage',
            '--disable-gpu-sandbox',
            '--ignore-gpu-blocklist',
          ]
        : [],
    },
  },
})
