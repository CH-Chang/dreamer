import { expect, it } from 'vitest'
import { importSigningKey, signRequest, verifyRequest } from '../src/signing'

const bytes = (text: string) => new TextEncoder().encode(text)
const request = {
  method: 'POST',
  path: '/api/dreams/listAll',
  date: '2026-10-05T08:00:00.000Z',
  nonce: 'a-unique-request-id',
  body: bytes('[]'),
}

it('matches a signature made by node:crypto', async () => {
  expect(await signRequest(await importSigningKey('key'), request)).toBe(
    '62867532432131690a4e0aca4dcff3db69daff4f46291f549cc9707c29bf9818',
  )
})

it('rejects a signature when any signed part or the key changes', async () => {
  const key = await importSigningKey('key')
  const signature = await signRequest(key, request)
  expect(await verifyRequest(key, request, signature)).toBe(true)
  const changes = [
    { method: 'GET' },
    { path: '/api/dreams/create' },
    { date: '2026-10-05T08:00:01.000Z' },
    { nonce: 'another-request-id' },
    { body: bytes('[1]') },
  ]
  for (const change of changes) expect(await verifyRequest(key, { ...request, ...change }, signature)).toBe(false)
  expect(await verifyRequest(await importSigningKey('other'), request, signature)).toBe(false)
  for (const bad of ['', 'zz', signature.slice(2)]) expect(await verifyRequest(key, request, bad)).toBe(false)
})
