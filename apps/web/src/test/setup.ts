import { configure } from '@testing-library/react'
import '@testing-library/jest-dom'
import { vi } from 'vitest'

class VisibleObserver {
  constructor(private readonly notify: (entries: { isIntersecting: boolean; target: Element }[]) => void) {}
  observe(target: Element) {
    this.notify([{ isIntersecting: true, target }])
  }
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('IntersectionObserver', VisibleObserver)
window.scrollTo = () => {}
URL.createObjectURL = () => 'blob:media'
URL.revokeObjectURL = () => {}
// jsdom brings its own Uint8Array, which Web Crypto users do not recognise.
globalThis.Uint8Array = new TextEncoder().encode().constructor as Uint8ArrayConstructor

configure({ asyncUtilTimeout: 10_000 })
