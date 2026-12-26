import { expect, test } from '../fixtures'
import { driveToken, readerEmail } from '../google-api'
import {
  expectAccessible,
  expectCanvasMoves,
  expectCanvasStill,
  expectNoHorizontalOverflow,
  expectTouchTargets,
  pressEnterWhileComposing,
} from '../page-checks'

// A blank page of our own origin without the policy of the real ones.
test.beforeEach(async ({ page }) => {
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
  await page.goto('/blank')
})

test('reports console errors and stops outside requests', async ({ page, guard }) => {
  await page.evaluate(() => fetch('https://example.com/leak').catch(() => console.error('blocked')))
  await expect(async () => expect(guard.take().join()).toMatch(/example\.com\/leak[^]*blocked/)).toPass()
  await page.evaluate(() => fetch('/api/nothing'))
  guard.allow(/404/)
})

test('never lets a socket out', async ({ page, guard }) => {
  guard.allow(/WebSocket/)
  const outcome = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const socket = new WebSocket('wss://example.com')
        socket.onopen = () => resolve('open')
        socket.onerror = () => resolve('blocked')
      }),
  )
  expect(outcome).toBe('blocked')
})

test('fakes Google sign-in, Drive and Vertex in the browser', async ({ page, account, guard, phrase, vertex }) => {
  guard.allow(/403|429/)
  await vertex('quota', 'success')
  await page.addScriptTag({ url: 'https://accounts.google.com/gsi/client' })
  const result = await page.evaluate(async ({ phrase, reader }) => {
    const { accounts } = (window as any).google
    const credential = await new Promise((resolve) => {
      accounts.id.initialize({ callback: (response: { credential: string }) => resolve(response.credential) })
      accounts.id.renderButton(document.body)
      document.querySelector('button')!.click()
    })
    const token = await new Promise<string>((resolve) =>
      accounts.oauth2
        .initTokenClient({ callback: (response: { access_token: string }) => resolve(response.access_token) })
        .requestAccessToken(),
    )
    const post = (url: string, body: unknown) =>
      fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    const drive = 'https://www.googleapis.com/drive/v3/files'
    const upload = drive.replace('/drive', '/upload/drive')
    const { id } = await (await post(`${upload}?uploadType=multipart`, { mimeType: 'image/png' })).json()
    const share = (who: object) => post(`${drive}/${id}/permissions`, { role: 'reader', ...who })
    const resumable = await post(`${upload}?uploadType=resumable`, { mimeType: 'video/webm' })
    const video = await fetch(resumable.headers.get('Location')!, { method: 'PUT', body: new Blob(['clip']) })
    const draw = () =>
      post('https://aiplatform.googleapis.com/v1/projects/mine/locations/global/publishers/google/models/image:generateContent', {
        contents: phrase,
        generationConfig: {},
      })
    return {
      credential,
      token,
      sharing: [(await share({ type: 'anyone' })).status, (await share({ type: 'user', emailAddress: reader })).status],
      video: await video.json(),
      drawing: [(await draw()).status, (await draw()).status],
    }
  }, { phrase, reader: readerEmail })
  expect(result).toEqual({
    credential: `google-${account.name}`,
    token: driveToken(account.name),
    sharing: [403, 200],
    video: { id: expect.any(String) },
    drawing: [429, 200],
  })
})

test('finds overflow, small targets and accessibility faults', async ({ page }) => {
  await page.setContent('<html lang="zh-Hant"><title>測試</title><main><h1>夢</h1><button style="width:90px;height:44px">儲存</button></main>')
  await expectNoHorizontalOverflow(page)
  await expectTouchTargets(page)
  await expectAccessible(page)

  await page.setContent('<div style="width:3000px">寬</div><button style="width:20px;height:20px"></button>')
  await expect(expectNoHorizontalOverflow(page)).rejects.toThrow('page width')
  await expect(expectTouchTargets(page)).rejects.toThrow('controls under 44px')
  await expect(expectAccessible(page)).rejects.toThrow('button-name')
})

test('tells a moving canvas from a still one', async ({ page }) => {
  await page.setContent('<p>文字</p><div class="plate-sheet" data-ready><canvas width="80" height="80"></canvas></div>')
  await expectCanvasStill(page)
  await page.evaluate(() => {
    const brush = document.querySelector('canvas')!.getContext('2d')!
    const draw = (time: number) => {
      brush.fillStyle = `hsl(${time / 5}, 80%, 50%)`
      brush.fillRect(0, 0, 80, 80)
      requestAnimationFrame(draw)
    }
    requestAnimationFrame(draw)
  })
  await expectCanvasMoves(page)
})

test('presses Enter inside an open Chinese composition', async ({ page }) => {
  await page.setContent('<input aria-label="標題">')
  const field = page.getByLabel('標題')
  await field.evaluate((element: HTMLElement) =>
    element.addEventListener('keydown', (event) => {
      element.dataset.pressed = `${event.key} ${event.isComposing} ${event.keyCode}`
    }),
  )
  await pressEnterWhileComposing(field, '夢境')
  await expect(field).toHaveValue('夢境')
  await expect(field).toHaveAttribute('data-pressed', 'Enter true 229')
})
