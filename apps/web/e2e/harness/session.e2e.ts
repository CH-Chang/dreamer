import { expect, test } from '../fixtures'
import { createMember, startSession } from '../member'
import { credentialPrefix, emailOf } from '../names'

test('asks a new user for the terms once', async ({ request, account }) => {
  const refused = await startSession(request, account.name)
  expect(refused.status()).toBe(409)
  expect(await refused.json()).toMatchObject({ reason: 'needs_terms' })

  const accepted = await startSession(request, account.name, { acceptedTerms: true })
  expect((await accepted.json()).user).toMatchObject({ email: emailOf(account.name), role: 'user' })
  expect((await startSession(request, account.name)).status()).toBe(200)
})

test('refuses an unknown credential', async ({ request }) => {
  expect((await request.post('/api/session', { data: { provider: 'google', credential: 'forged' } })).status()).toBe(401)
})

test('renews a session and refuses unsigned and repeated requests', async ({ request, member }) => {
  const renewed = createMember(request, member.name, await (await member.post('session/renew')).json())
  expect(await renewed.gateway.users.profile()).toMatchObject({ email: member.email })

  const body = '[]'
  const headers = await renewed.sign('POST', 'users/profile', body)
  const send = (sent: Record<string, string>) => request.post('/api/users/profile', { data: Buffer.from(body), headers: sent })
  const { 'X-Signature': _signature, ...unsigned } = headers
  expect((await send(unsigned)).status()).toBe(401)
  expect((await send(headers)).status()).toBe(200)
  expect((await send(headers)).status()).toBe(409)
})

test('keeps the browser session in a hidden cookie until logout', async ({ page, member }) => {
  await page.request.post('/api/session', { data: { provider: 'google', credential: credentialPrefix + member.name } })
  expect(await page.context().cookies()).toMatchObject([{ name: 'session', httpOnly: true, sameSite: 'Lax' }])
  await page.request.delete('/api/session')
  expect(await page.context().cookies()).toEqual([])
})
