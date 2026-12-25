const HANDLE = /^[a-z][a-z0-9_]{2,19}$/
const RESERVED = new Set(
  'admin administrator anonymous api dreamer everyone help me moderator null official root staff support system undefined'.split(' '),
)

export const HANDLE_CHANGE_DAYS = 30

export const normalizeHandle = (value: string) => value.trim().replace(/^@/, '').toLowerCase()

export const isHandle = (value: unknown): value is string =>
  typeof value === 'string' && HANDLE.test(value) && !RESERVED.has(value)

export const suggestHandle = () =>
  `dream_${Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => (byte % 36).toString(36)).join('')}`
