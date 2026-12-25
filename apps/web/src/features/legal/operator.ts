export const operator = {
  name: 'CHH Software',
  email: 'ch.chang.software@gmail.com',
  effectiveDate: '2027 年 1 月 1 日',
  minimumAge: 18,
}

export const effectiveNote = `${operator.effectiveDate}起生效`

export const ageRules = [
  `年滿 ${operator.minimumAge} 歲才能使用夢貘，因為它使用的 AI 服務只開放給成年人。`,
  '第一次登入時會請你確認年齡並同意條款，確認的時間會記在你的帳號裡。',
]
