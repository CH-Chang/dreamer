import type { User } from '@dreamer/core'
import { requestText, type SignableRequest } from '@dreamer/core/signing'
import { isAndroid } from '.'
import type { IssuedCredentials } from '../session-credentials'

// A plugin proxy answers to `then`, so it must not be returned from an async function by itself.
const plugin = async () => ({ session: (await import('./device-session-plugin')).DeviceSession })

// The native screens of the app use the same session.
export const deviceSession = {
  async read() {
    if (!isAndroid) return null
    return (await (await plugin()).session.read()).credentials ?? null
  },

  async save(user: User, issued: IssuedCredentials) {
    if (!isAndroid) return false
    return (await (await plugin()).session.save({ ...issued, user })).isShared
  },

  async clear() {
    if (isAndroid) await (await plugin()).session.clear()
  },

  async sign(request: SignableRequest) {
    return (await (await plugin()).session.sign({ text: await requestText(request) })).signature
  },
}
