import { existsSync } from 'node:fs'
import { chromium, defineConfig, webkit } from '@playwright/test'
import { origin, port, standaloneOrigin } from './e2e/sites'

const ci = Boolean(process.env.CI)
const channel = ci || existsSync(chromium.executablePath()) ? undefined : 'chrome'
const desktop = { viewport: { width: 1440, height: 900 } }

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: './e2e/.results',
  fullyParallel: true,
  // The scene draws with software WebGL, so every browser needs cores of its own.
  workers: ci ? 2 : 3,
  forbidOnly: ci,
  timeout: ci ? 120_000 : 60_000,
  expect: { timeout: ci ? 15_000 : 5_000 },
  reporter: ci ? [['list'], ['html', { open: 'never', outputFolder: './e2e/.report' }]] : 'list',
  use: {
    baseURL: origin,
    locale: 'zh-TW',
    colorScheme: 'dark',
    timezoneId: 'Asia/Taipei',
    serviceWorkers: 'block',
    // The scene then stands still, which software WebGL can afford. Specs about motion turn it back on.
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Anything the page.route fakes miss, such as preconnect, ends at a closed port.
    launchOptions: { proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost' } },
  },
  projects: [
    { name: 'harness', testDir: './e2e/harness', use: { ...desktop, channel } },
    { name: 'desktop', testDir: './e2e/ui', use: { ...desktop, channel } },
    {
      name: 'mobile',
      testDir: './e2e/ui',
      grepInvert: /@desktop/,
      use: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, channel },
    },
    { name: 'standalone', testDir: './e2e/standalone', use: { ...desktop, baseURL: standaloneOrigin, channel } },
    ...(ci || existsSync(webkit.executablePath())
      ? [
          {
            name: 'webkit',
            testDir: './e2e/ui',
            testMatch: ['visitor.e2e.ts', 'dreams.e2e.ts'],
            use: { ...desktop, browserName: 'webkit' as const },
          },
        ]
      : []),
  ],
  webServer: {
    command: 'node --import tsx e2e/server.ts',
    url: `${origin}/api/health`,
    env: { E2E_PORT: String(port) },
    reuseExistingServer: false,
  },
})
