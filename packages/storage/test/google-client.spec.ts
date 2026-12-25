import { expect, it } from 'vitest'
import { createGoogleRequest, prepareSpreadsheet } from '../src/google-sheets'
import { createFakeGoogle } from './fake-google'

const failure = (status: number, reason = '') => Response.json({ error: { errors: [{ reason }] } }, { status })

function open(...failures: Response[]) {
  const google = createFakeGoogle()
  google.state.failures = failures
  const pauses: number[] = []
  const rejected: (string | undefined)[] = []
  const request = createGoogleRequest(
    async (token) => `token${rejected.push(token)}`,
    google.fetcher,
    async (milliseconds) => void pauses.push(milliseconds),
  )
  return { ...google, prepare: () => prepareSpreadsheet(request, 'sheet'), pauses, rejected }
}

it('waits longer before each retry when Google is busy', async () => {
  const { prepare, pauses } = open(failure(429), failure(503), failure(403, 'userRateLimitExceeded'))
  await prepare()
  expect(pauses.map((pause) => Math.floor(pause / 1000))).toEqual([1, 2, 4])
})

it('stops retrying after three attempts', async () => {
  const { prepare, state } = open(...Array.from({ length: 5 }, () => failure(503)))
  await expect(prepare()).rejects.toMatchObject({ status: 503 })
  expect(state.requests).toBe(4)
})

it('replaces a rejected token once', async () => {
  const recovered = open(failure(401))
  await recovered.prepare()
  expect(recovered.rejected.slice(0, 2)).toEqual([undefined, 'token1'])

  const revoked = open(failure(401), failure(401))
  await expect(revoked.prepare()).rejects.toMatchObject({ status: 401 })
  expect(revoked.pauses).toEqual([])
})

it('does not retry a permission error', async () => {
  const { prepare, state } = open(failure(403, 'insufficientPermissions'))
  await expect(prepare()).rejects.toMatchObject({ status: 403 })
  expect(state.requests).toBe(1)
})
