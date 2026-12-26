import { isSameText } from '@dreamer/core/signing'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const SECRET_LENGTH = 32
const DIGITS = 6
export const STEP_MS = 30_000

export const createTotpSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(SECRET_LENGTH)), (byte) => alphabet[byte & 31]).join('')

export const totpUri = (secret: string, issuer: string, account: string) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`

function decodeSecret(secret: string) {
  const bits = Array.from(secret, (letter) => alphabet.indexOf(letter).toString(2).padStart(5, '0')).join('')
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => parseInt(byte, 2))
}

export const totpStep = (time: Date) => Math.floor(time.getTime() / STEP_MS)

export async function totpCodes(secret: string, steps: number[]): Promise<string[]> {
  const key = await crypto.subtle.importKey('raw', decodeSecret(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  return Promise.all(
    steps.map(async (step) => {
      const counter = new DataView(new ArrayBuffer(8))
      counter.setBigUint64(0, BigInt(step))
      const digest = new DataView(await crypto.subtle.sign('HMAC', key, counter.buffer))
      const value = digest.getUint32(digest.getUint8(19) & 15) & 0x7fffffff
      return String(value % 10 ** DIGITS).padStart(DIGITS, '0')
    }),
  )
}

// Allows for a clock that is up to one step early or late.
export async function findTotpStep(secret: string, code: string, time: Date): Promise<number | undefined> {
  const steps = [0, -1, 1].map((drift) => totpStep(time) + drift)
  const digits = code.replace(/\s/g, '')
  const isMatch = (await totpCodes(secret, steps)).map((expected) => isSameText(expected, digits))
  return steps.find((_, index) => isMatch[index])
}
