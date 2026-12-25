import type { APIRequestContext, BrowserContext, Route } from '@playwright/test'
import { driveToken, readerEmail, type Outcome } from './google-api'
import type { Guard } from './guard'
import { credentialPrefix } from './names'

export interface GoogleAccount {
  name: string
}

const drive = 'https://www.googleapis.com/drive/v3/files'

const identityScript = (name: string) => `
  let onCredential
  window.google = { accounts: {
    id: {
      initialize: ({ callback }) => { onCredential = callback },
      renderButton: (element) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = '使用 Google 登入'
        button.style.minHeight = '44px'
        button.onclick = () => onCredential({ credential: '${credentialPrefix}${name}' })
        element.replaceChildren(button)
      },
      prompt() {},
      cancel() {},
      disableAutoSelect() {},
    },
    oauth2: {
      initTokenClient: (client) => Object.assign(client, {
        requestAccessToken: () => queueMicrotask(() => client.callback({
          access_token: '${driveToken(name)}', expires_in: 3600, scope: client.scope,
        })),
      }),
      hasGrantedAllScopes: () => true,
    },
  } }`

async function forward(route: Route, server: APIRequestContext, guard: Guard) {
  const request = route.request()
  if (request.method() === 'OPTIONS') {
    return route.fulfill({
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': '*',
        'Access-Control-Allow-Headers': 'authorization, content-type, x-goog-api-key, x-upload-content-type, x-upload-content-length',
      },
    })
  }
  const {
    authorization = '',
    'content-type': type = '',
    'x-upload-content-type': uploadType = '',
    'x-goog-api-key': key = '',
  } = request.headers()
  const response = await server.fetch('/e2e/google', {
    params: { url: request.url() },
    method: request.method(),
    headers: { Authorization: authorization, 'Content-Type': type, 'X-Upload-Content-Type': uploadType, 'X-Goog-Api-Key': key },
    data: request.postDataBuffer() ?? undefined,
  })
  if (response.status() === 501) guard.report(await response.text())
  await route.fulfill({
    response,
    headers: { ...response.headers(), 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Location' },
  })
}

export async function fakeGoogle(context: BrowserContext, origin: string, account: GoogleAccount, guard: Guard) {
  await context.route(
    (url) => url.protocol.startsWith('http') && url.hostname !== new URL(origin).hostname,
    (route) => {
      const { hostname, pathname } = new URL(route.request().url())
      if (hostname === 'accounts.google.com' && pathname === '/gsi/client') {
        return route.fulfill({ contentType: 'text/javascript', body: identityScript(account.name) })
      }
      if (hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
      if (/\.google(apis|usercontent)\.com$/.test(hostname)) return forward(route, context.request, guard)
      guard.report(`Unexpected request to ${route.request().url()}`)
      return route.abort()
    },
  )
}

export async function scriptGoogle(request: APIRequestContext, key: string, outcomes: Outcome[]) {
  await request.post('/e2e/script', { data: { key, outcomes } })
}

export async function loseFromDrive(request: APIRequestContext, name: string, fileId: string) {
  await request.post('/e2e/age', { data: { url: `drive://${fileId}` } })
  await request.delete('/e2e/google', {
    params: { url: `${drive}/${fileId}` },
    headers: { Authorization: `Bearer ${driveToken(name)}` },
  })
}

export async function uploadToDrive(
  request: APIRequestContext,
  name: string,
  { mimeType = 'image/png', shared = true } = {},
): Promise<string> {
  const call = async (url: string, data: object) =>
    (
      await request.post('/e2e/google', {
        params: { url },
        headers: { Authorization: `Bearer ${driveToken(name)}` },
        data,
      })
    ).json()
  const { id } = await call(`${drive.replace('/drive', '/upload/drive')}?uploadType=multipart`, { mimeType })
  if (shared) await call(`${drive}/${id}/permissions`, { type: 'user', role: 'reader', emailAddress: readerEmail })
  return id
}
