export const adminName = 'e2e_admin'
export const newcomer = 'newcomer'
export const credentialPrefix = 'google-'
export const emailOf = (name: string) => `${name}@e2e.test`
export const uniqueName = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`
