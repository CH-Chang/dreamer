import { afterEach, expect, it, vi } from 'vitest'
import { clearReturnTo, readReturnTo, rememberReturnTo } from '../return-to'

afterEach(() => vi.restoreAllMocks())

it('forgets the way back while the browser blocks storage', () => {
  for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
  }
  rememberReturnTo('/feed')
  expect(readReturnTo()).toBeNull()
  clearReturnTo()
})
