import { prefersReducedMotion } from './useReducedMotionSafe'

const PRESSED = '.btn, button.chip, a.chip, .segment label, .menu-item, .option, .ink'
const SPREAD_MS = 320

const controlAt = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>(`a, .field, ${PRESSED}`) : null

function spreadInk(control: HTMLElement) {
  if (!control.matches(PRESSED) || control.matches('[aria-disabled="true"], :disabled, :disabled *')) return
  if (prefersReducedMotion()) return
  const at = 'at var(--x, 50%) var(--y, 50%)'
  control.animate?.(
    [
      { clipPath: `circle(0% ${at})`, opacity: 0.3 },
      { clipPath: `circle(142% ${at})`, opacity: 0 },
    ],
    { duration: SPREAD_MS, easing: 'ease-out', pseudoElement: '::after' },
  )
}

function onPointerDown({ target, button, clientX, clientY }: PointerEvent) {
  const control = controlAt(target)
  if (!control || button) return
  const { left, top, width, height } = control.getBoundingClientRect()
  control.style.setProperty('--x', `${((clientX - left) / width) * 100}%`)
  control.style.setProperty('--y', `${((clientY - top) / height) * 100}%`)
  spreadInk(control)
}

function onKeyDown({ target, key, repeat }: KeyboardEvent) {
  const control = controlAt(target)
  if (!control || repeat || (key !== 'Enter' && key !== ' ')) return
  control.style.removeProperty('--x')
  control.style.removeProperty('--y')
  spreadInk(control)
}

// The styles draw every answer. This only tells them where the control was pressed.
export function answerTouch() {
  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true })
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true })
}
