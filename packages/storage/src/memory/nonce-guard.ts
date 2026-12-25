import type { NonceGuard } from '@dreamer/core'

export function createMemoryNonceGuard(): NonceGuard {
  const claimed = new Map<string, number>()
  return async (nonce, expiresAt) => {
    const now = Date.now()
    for (const [key, expiry] of claimed) {
      if (expiry >= now) break
      claimed.delete(key)
    }
    if (claimed.has(nonce)) return false
    claimed.set(nonce, expiresAt)
    return true
  }
}
