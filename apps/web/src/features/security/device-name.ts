const devices: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS/, 'Mac'],
  [/Linux/, 'Linux'],
]

export const deviceName = (agent = navigator.userAgent) =>
  devices.find(([pattern]) => pattern.test(agent))?.[1] ?? '通行密鑰'
