import { base64url } from 'jose'

const encoder = new TextEncoder()
const IV_LENGTH = 12

// Encrypts what the server must read again. The context has to be the same when it is opened.
export function createSealer(secret: string, purpose: string) {
  const deriveKey = async () => {
    const root = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const bytes = await crypto.subtle.sign('HMAC', root, encoder.encode(`sealing:${purpose}`))
    return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
  }
  let derived: Promise<CryptoKey> | undefined
  const key = () => (derived ??= deriveKey())

  return {
    async seal(text: string, context: string): Promise<string> {
      const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH))
      const algorithm = { name: 'AES-GCM', iv, additionalData: encoder.encode(context) }
      const sealed = new Uint8Array(await crypto.subtle.encrypt(algorithm, await key(), encoder.encode(text)))
      return `${base64url.encode(iv)}.${base64url.encode(sealed)}`
    },

    async open(sealed: string, context: string): Promise<string | null> {
      try {
        const [iv, content] = sealed.split('.').map((part) => new Uint8Array(base64url.decode(part)))
        const algorithm = { name: 'AES-GCM', iv, additionalData: encoder.encode(context) }
        return new TextDecoder().decode(await crypto.subtle.decrypt(algorithm, await key(), content))
      } catch {
        return null
      }
    },
  }
}
