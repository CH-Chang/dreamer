export interface SignableRequest {
  method: string
  path: string
  date: string
  nonce: string
  body: Uint8Array<ArrayBuffer>
}

const algorithm = { name: 'HMAC', hash: 'SHA-256' }
const encoder = new TextEncoder()

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('')

const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16))

export const sha256Hex = async (data: string | Uint8Array<ArrayBuffer>) =>
  toHex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? encoder.encode(data) : data))

export async function requestText({ method, path, date, nonce, body }: SignableRequest) {
  const digest = await sha256Hex(body)
  return ['DREAMER-HMAC-SHA256', method, path, date, nonce, digest].join('\n')
}

const canonicalize = async (request: SignableRequest) => encoder.encode(await requestText(request))

export const importSigningKey = (secret: string): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', encoder.encode(secret), algorithm, false, ['sign', 'verify'])

// Takes the same time wherever the two differ.
export function isSameText(one: string, other: string): boolean {
  let difference = one.length ^ other.length
  for (let index = 0; index < one.length; index++) difference |= one.charCodeAt(index) ^ other.charCodeAt(index)
  return difference === 0
}

export const signText = async (key: CryptoKey, text: string) =>
  toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)))

// Google signs this value, so an ID token made for one server is useless at every other.
export const bindNonce = (origin: string, nonce: string) => sha256Hex(`${origin}\n${nonce}`)

export const signRequest = async (key: CryptoKey, request: SignableRequest) =>
  toHex(await crypto.subtle.sign('HMAC', key, await canonicalize(request)))

export const verifyRequest = async (key: CryptoKey, request: SignableRequest, signature: string) =>
  /^[0-9a-f]{64}$/.test(signature) &&
  crypto.subtle.verify('HMAC', key, fromHex(signature), await canonicalize(request))
