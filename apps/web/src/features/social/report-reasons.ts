import type { ReportReason } from '@dreamer/core'

export const reportReasons: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: '垃圾訊息或廣告' },
  { value: 'harassment', label: '騷擾或霸凌' },
  { value: 'sexual', label: '色情內容' },
  { value: 'illegal', label: '違法內容' },
  { value: 'other', label: '其他' },
]

export const reasonLabel = (reason: ReportReason) => reportReasons.find(({ value }) => value === reason)?.label
