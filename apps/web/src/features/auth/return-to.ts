import { tryStorage } from '../../shared/storage'

const KEY = 'dreamer_return_to'

export const rememberReturnTo = (address: string) => tryStorage(() => sessionStorage.setItem(KEY, address))

export const readReturnTo = () => tryStorage(() => sessionStorage.getItem(KEY))

export const clearReturnTo = () => tryStorage(() => sessionStorage.removeItem(KEY))
