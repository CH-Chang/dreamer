import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { expectAccessible, expectNoHorizontalOverflow, expectTouchTargets } from '../page-checks'

const releaseUrl = 'https://api.github.com/repos/CH-Chang/dreamer/releases/latest'
const apkUrl = 'https://github.com/CH-Chang/dreamer/releases/download/v1.0.5/dreamer-v1.0.5.apk'

interface BridgeOptions {
  version: string
  allowSequence: boolean[]
}

interface BridgeState {
  calls: string[]
  downloads: string[]
  emit: (plugin: string, event: string, data: unknown) => void
  finishDownload: () => void
}

declare global {
  interface Window {
    __capMock: BridgeState
  }
}

async function mockAndroidBridge(page: Page, options: BridgeOptions) {
  await page.route((url) => url.hostname === 'localhost', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback()
    const response = await route.fetch()
    const headers = { ...response.headers() }
    delete headers['content-security-policy']
    await route.fulfill({ response, headers })
  })
  await page.addInitScript(({ version, allowSequence }: BridgeOptions) => {
    const listeners = new Map<string, (data: unknown) => void>()
    const calls: string[] = []
    const downloads: string[] = []
    let sequenceIndex = 0
    let listenerId = 0
    let resolveDownload: (() => void) | null = null

    const emit = (plugin: string, event: string, data: unknown) => {
      for (const [key, callback] of listeners) {
        if (key.startsWith(`${plugin}:${event}:`)) callback(data)
      }
    }

    const win = window as unknown as Record<string, unknown>
    win.androidBridge = {}
    win.__capMock = {
      calls,
      downloads,
      emit,
      finishDownload: () => {
        const done = resolveDownload
        resolveDownload = null
        done?.()
      },
    }
    win.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      PluginHeaders: [
        { name: 'SystemBars', methods: [{ name: 'setStyle', rtype: 'promise' }] },
        { name: 'Appearance', methods: [{ name: 'choose', rtype: 'promise' }] },
        { name: 'DeviceSession', methods: ['read', 'save', 'clear', 'sign'].map((name) => ({ name, rtype: 'promise' })) },
        {
          name: 'App',
          methods: [
            { name: 'getInfo', rtype: 'promise' },
            { name: 'exitApp', rtype: 'promise' },
            { name: 'addListener', rtype: 'callback' },
            { name: 'removeListener', rtype: 'promise' },
          ],
        },
        {
          name: 'Speech',
          methods: [
            { name: 'isAvailable', rtype: 'promise' },
            { name: 'checkPermissions', rtype: 'promise' },
          ],
        },
        {
          name: 'AppUpdater',
          methods: [
            { name: 'download', rtype: 'promise' },
            { name: 'canInstall', rtype: 'promise' },
            { name: 'openInstallSettings', rtype: 'promise' },
            { name: 'install', rtype: 'promise' },
            { name: 'cleanup', rtype: 'promise' },
            { name: 'addListener', rtype: 'callback' },
            { name: 'removeListener', rtype: 'promise' },
          ],
        },
      ],
      nativeCallback(plugin: string, method: string, data: { eventName: string }, callback: (payload: unknown) => void) {
        if (method === 'addListener') {
          const id = `${plugin}:${data.eventName}:${++listenerId}`
          listeners.set(id, callback)
          return id
        }
        return undefined
      },
      async nativePromise(plugin: string, method: string, data?: { url?: string; callbackId?: string }) {
        calls.push(`${plugin}.${method}`)
        if (method === 'removeListener' && data?.callbackId) {
          listeners.delete(data.callbackId)
          return
        }
        if (plugin === 'App' && method === 'getInfo') return { version, build: '1', id: 'app.dreamer.journal', name: '夢貘' }
        if (plugin === 'DeviceSession') return method === 'save' ? { isShared: false } : {}
        if (plugin === 'Speech' && method === 'isAvailable') return { available: false }
        if (plugin === 'Speech' && method === 'checkPermissions') return { microphone: 'prompt' }
        if (plugin === 'AppUpdater' && method === 'download') {
          downloads.push(data?.url ?? '')
          return new Promise<void>((resolve) => {
            resolveDownload = resolve
          })
        }
        if (plugin === 'AppUpdater' && method === 'canInstall') {
          const allowed = allowSequence[Math.min(sequenceIndex, allowSequence.length - 1)]
          sequenceIndex += 1
          return { allowed }
        }
        return undefined
      },
    }
  }, options)
}

async function mockLatestRelease(page: Page, tagName: string) {
  await page.route(releaseUrl, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tag_name: tagName,
        assets: [
          {
            name: `dreamer-${tagName}.apk`,
            browser_download_url: `https://github.com/CH-Chang/dreamer/releases/download/${tagName}/dreamer-${tagName}.apk`,
          },
        ],
      }),
    }),
  )
}

test('prompts, downloads with progress, and installs an Android update', async ({ page, isMobile }) => {
  await mockAndroidBridge(page, { version: 'v1.0.4', allowSequence: [true] })
  await mockLatestRelease(page, 'v1.0.5')

  await page.goto('/')
  const dialog = page.getByRole('alertdialog', { name: '發現新版本 v1.0.5' })
  await expect(dialog).toBeVisible()
  await expectNoHorizontalOverflow(page)
  if (isMobile) await expectTouchTargets(page)
  await expectAccessible(page)

  await dialog.getByRole('button', { name: '立即更新' }).click()
  await expect.poll(() => page.evaluate(() => window.__capMock.downloads)).toEqual([apkUrl])
  await page.evaluate(() => window.__capMock.emit('AppUpdater', 'progress', { progress: 45 }))
  await expect(dialog.getByText('正在下載更新… 45%')).toBeVisible()
  await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45')
  await expectAccessible(page)

  await page.evaluate(() => window.__capMock.finishDownload())
  await expect.poll(() => page.evaluate(() => window.__capMock.calls.includes('AppUpdater.install'))).toBe(true)
  await expect(dialog.getByRole('button', { name: '立即安裝' })).toBeVisible()
})

test('requests install permission and resumes installation on return', async ({ page }) => {
  await mockAndroidBridge(page, { version: 'v1.0.4', allowSequence: [false, true] })
  await mockLatestRelease(page, 'v1.0.5')

  await page.goto('/')
  const dialog = page.getByRole('alertdialog', { name: '發現新版本 v1.0.5' })
  await dialog.getByRole('button', { name: '立即更新' }).click()
  await expect.poll(() => page.evaluate(() => window.__capMock.downloads)).toEqual([apkUrl])
  await page.evaluate(() => window.__capMock.finishDownload())

  await expect(dialog.getByRole('button', { name: '前往設定' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.__capMock.calls.includes('AppUpdater.openInstallSettings'))).toBe(true)
  expect(await page.evaluate(() => window.__capMock.calls.includes('AppUpdater.install'))).toBe(false)

  await page.evaluate(() => window.__capMock.emit('App', 'appStateChange', { isActive: true }))
  await expect.poll(() => page.evaluate(() => window.__capMock.calls.includes('AppUpdater.install'))).toBe(true)
})

test('cleans cached apk and supports manual update check in settings', async ({ signedInPage: page }) => {
  await page.evaluate(() => {
    localStorage.setItem(
      'dreamer_connection',
      JSON.stringify({ state: { mode: 'server', serverUrl: '', driveOpened: false, aiOffered: false }, version: 0 }),
    )
  })
  await mockAndroidBridge(page, { version: 'v1.0.5', allowSequence: [true] })
  await mockLatestRelease(page, 'v1.0.5')

  await page.goto('/settings')
  await expect.poll(() => page.evaluate(() => window.__capMock.calls.includes('AppUpdater.cleanup'))).toBe(true)
  await expect(page.getByText('目前版本 v1.0.5')).toBeVisible()
  await page.getByRole('button', { name: '檢查更新' }).click()
  await expect(page.getByText('目前已經是最新版本')).toBeVisible()

  await mockLatestRelease(page, 'v1.0.6')
  await page.getByRole('button', { name: '檢查更新' }).click()
  await expect(page.getByRole('alertdialog', { name: '發現新版本 v1.0.6' })).toBeVisible()
})
