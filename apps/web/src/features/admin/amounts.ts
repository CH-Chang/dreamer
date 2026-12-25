import type { RateLimitInput } from '@dreamer/core'

export interface Amounts {
  daily: string
  monthly: string
}

export const noAmounts: Amounts = { daily: '', monthly: '' }

export const periods = [
  { period: 'daily', label: '每日' },
  { period: 'monthly', label: '每月' },
] as const

export const amountsOf = ({ daily_limit, monthly_limit }: Pick<RateLimitInput, 'daily_limit' | 'monthly_limit'>): Amounts => ({
  daily: String(daily_limit),
  monthly: String(monthly_limit),
})

export const isFilled = ({ daily, monthly }: Amounts) => daily !== '' && monthly !== ''

export const readAmounts = ({ daily, monthly }: Amounts) => ({
  daily_limit: Number(daily),
  monthly_limit: Number(monthly),
})
