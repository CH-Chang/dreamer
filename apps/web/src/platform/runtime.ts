import { isNative } from './native'

export const isStandalone = isNative || import.meta.env.VITE_STANDALONE === 'true'
