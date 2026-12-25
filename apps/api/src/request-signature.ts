import type { Counters } from '@dreamer/core'
import { verifyRequest } from '@dreamer/core/signing'
import type { Session } from './auth'

const tolerance = 5 * 60 * 1000
const noncePattern = /^[\w-]{16,64}$/
const datePattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/

export type SignatureResult = 'valid' | 'invalid' | 'stale' | 'replayed'

export async function checkSignature(
  request: Request,
  body: Uint8Array<ArrayBuffer>,
  session: Session,
  counters: Counters,
  now: () => Date,
): Promise<SignatureResult> {
  const date = request.headers.get('X-Date') ?? ''
  const nonce = request.headers.get('X-Nonce') ?? ''
  const signature = request.headers.get('X-Signature') ?? ''
  if (!datePattern.test(date) || !noncePattern.test(nonce)) return 'invalid'

  const { pathname, search } = new URL(request.url)
  const signed = { method: request.method, path: pathname + search, date, nonce, body }
  if (!(await verifyRequest(session.signingKey, signed, signature))) return 'invalid'

  const signedAt = Date.parse(date)
  if (!(Math.abs(now().getTime() - signedAt) <= tolerance)) return 'stale'
  // Reading a file twice changes nothing, so it does not cost a write.
  if (request.method === 'GET') return 'valid'
  const isNew = await counters.take({ id: `${session.id}:${nonce}`, limit: 1, expiresAt: signedAt + tolerance })
  return isNew ? 'valid' : 'replayed'
}
