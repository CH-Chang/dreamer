import { DomainError, type NonceGuard } from '@dreamer/core'

const dayMs = 86_400_000
const taipeiOffsetMs = 8 * 3_600_000

export const textDailyLimit = 20

export const createTextQuota = (claimNonce: NonceGuard, now: () => Date) => async (userId: string) => {
  const day = Math.floor((now().getTime() + taipeiOffsetMs) / dayMs)
  const expiresAt = (day + 1) * dayMs - taipeiOffsetMs
  for (let slot = 0; slot < textDailyLimit; slot++) {
    if (await claimNonce(`text:${userId}:${day}:${slot}`, expiresAt)) return
  }
  throw new DomainError('quota', '今日的 AI 文字額度已用完')
}
