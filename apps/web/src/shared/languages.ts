import type { Language } from '@dreamer/core'

export const languageOptions: { value: Language; label: string }[] = [
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en-US', label: 'English' },
  { value: 'zh-CN', label: '简体中文' },
]

export function detectLanguage(): Language {
  if (/^zh-(CN|SG|Hans)/i.test(navigator.language)) return 'zh-CN'
  return /^en/i.test(navigator.language) ? 'en-US' : 'zh-TW'
}
