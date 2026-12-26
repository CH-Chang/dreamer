// Reading or writing throws while the browser blocks the data of the site.
export function tryStorage<T>(access: () => T): T | null {
  try {
    return access()
  } catch {
    return null
  }
}
