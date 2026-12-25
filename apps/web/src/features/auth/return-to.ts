const KEY = 'dreamer_return_to'

export const rememberReturnTo = (address: string) => sessionStorage.setItem(KEY, address)

export const readReturnTo = () => sessionStorage.getItem(KEY)

export const clearReturnTo = () => sessionStorage.removeItem(KEY)
