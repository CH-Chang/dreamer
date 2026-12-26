import { quotaPeriods, type Counters } from '@dreamer/core'
import { ApiError } from './errors'

export type Rate = 'address' | 'session' | 'user' | 'write' | 'ai'

export type CheckRate = (rate: Rate, key: string) => Promise<boolean>

const minute = 60_000

// The bindings in wrangler.jsonc carry the same numbers.
export const ratesPerMinute: Record<Rate, number> = { address: 300, session: 20, user: 600, write: 60, ai: 10 }

const dailyWrites: Record<string, number> = {
  'dreams/create': 100,
  'comments/create': 200,
  'artworks/begin': 100,
  'social/follow': 100,
  'social/block': 100,
  'social/report': 20,
  'messages/send': 1000,
  'matching/join': 20,
  'matching/invite': 100,
  'matching/send': 1000,
  'matching/report': 20,
}

export const isWrite = (method: string) =>
  /^(create|update|delete|save|begin|finish|fail|restore|setOperation|exportData)/.test(method) ||
  /^(follow|unfollow|block|unblock|report|resolveReport|send|accept|decline|read|unsend|clear|openOnce|forgetPhotos)$/.test(method) ||
  /^(join|leave|invite|skip|setReveal|close)$/.test(method)

export const createCounterRates =
  (counters: Counters, now: () => Date): CheckRate =>
  (rate, key) => {
    const window = Math.floor(now().getTime() / minute)
    return counters.take({ id: `${rate}:${key}:${window}`, limit: ratesPerMinute[rate], expiresAt: (window + 1) * minute })
  }

// One household usually holds a whole /64 of IPv6 addresses.
export const addressKey = (address: string) =>
  address.includes('.') ? address : address.split(':').slice(0, 4).join(':')

export function createLimits(counters: Counters, checkRate: CheckRate, now: () => Date) {
  return {
    async requireRate(rate: Rate, key: string) {
      if (!(await checkRate(rate, key))) throw new ApiError(429, '操作太頻繁，請稍候一分鐘再試')
    },

    async requireDailyWrite(userId: string, path: string) {
      const limit = dailyWrites[path]
      if (!limit) return
      const { day } = quotaPeriods(now())
      const isFree = await counters.take({ id: `${path}:${userId}:${day.name}`, limit, expiresAt: day.endsAt })
      if (!isFree) throw new ApiError(429, '今天新增得太多了，明天再來')
    },
  }
}
