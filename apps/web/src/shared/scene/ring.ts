import type { Uniforms } from './uniforms'

export function createRing(u: Uniforms) {
  let ring: HTMLElement | null = null
  let inView = false

  return {
    isShown: () => inView && ring !== null && ring.isConnected,

    // Tells whether the ring came or went.
    measure(width: number, height: number) {
      const wasInView = inView
      ring = document.querySelector<HTMLElement>('[data-circle]')
      const box = ring?.getBoundingClientRect()
      inView = box !== undefined && box.width > 0 && box.top < height && box.bottom > 0
      if (box && inView) {
        u.circle.value.set(
          (box.left + box.width / 2 - width / 2) / height,
          1 - (box.top + box.height / 2) / height,
          (Math.max(box.width, box.height) * Number(ring!.dataset.circle)) / height,
          1,
        )
      }
      return inView !== wasInView
    },
  }
}
