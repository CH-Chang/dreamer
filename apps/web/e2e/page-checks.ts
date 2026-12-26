import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'

const interactive = 'a[href], button, input, select, textarea, [role=button], [role=switch], [role=combobox], [role=option]'

interface Box {
  name: string
  left: number
  right: number
  width: number
  height: number
}

const measureControls = (page: Page) =>
  page.locator(interactive).evaluateAll((elements) =>
    elements
      .filter((element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .filter((element) => !(element instanceof HTMLAnchorElement && element.closest('p')))
      // This row scrolls sideways.
      .filter((element) => !element.closest('.explore-people'))
      .map((element) => {
        const target = element.matches('input[type=checkbox], input[type=radio]')
          ? (element.closest('label') ?? element)
          : element
        const { left, right, width, height } = target.getBoundingClientRect()
        const name = element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 30)
        return { name: name || element.outerHTML.slice(0, 80), left, right, width, height }
      }),
  )

export async function expectNoHorizontalOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    width: document.documentElement.clientWidth,
  }))
  const isOutside = ({ left, right }: Box) => left < -0.5 || right > width + 0.5
  expect((await measureControls(page)).filter(isOutside), 'controls outside the screen').toEqual([])
  expect(scroll, 'page width').toBeLessThanOrEqual(width)
}

export async function expectTouchTargets(page: Page, size = 44) {
  const isSmall = ({ width, height }: Box) => width < size - 0.5 || height < size - 0.5
  expect((await measureControls(page)).filter(isSmall), `controls under ${size}px`).toEqual([])
}

// Every row of a form reaches both edges of its form.
export async function expectFormsFill(page: Page) {
  const ragged = await page.locator('main form:not(.composer)').evaluateAll((forms) =>
    forms.flatMap((form) => {
      const { left, right } = form.getBoundingClientRect()
      const rows = new Map<number, { left: number; right: number; name: string }>()
      for (const part of form.querySelectorAll('.field, .segment, .choices, .swatches, .actions, :scope > .btn')) {
        const box = part.getBoundingClientRect()
        const row = rows.get(Math.round(box.top)) ?? { left: Infinity, right: 0, name: part.className }
        rows.set(Math.round(box.top), { ...row, left: Math.min(row.left, box.left), right: Math.max(row.right, box.right) })
      }
      return [...rows.values()].filter((row) => row.left > left + 1 || row.right < right - 1)
    }),
  )
  expect(ragged, 'rows that end inside the form').toEqual([])
}

// Test machines draw by CPU, where motion reduces by itself.
export const chooseFullMotion = (page: Page) => page.addInitScript(() => localStorage.setItem('dreamer_motion', 'full'))

const canvasFrame = (page: Page) =>
  page.screenshot({ style: 'body * { visibility: hidden !important } canvas { visibility: visible !important }' })

export async function expectCanvasMoves(page: Page) {
  await expect(page.locator('.plate-sheet[data-ready] > canvas').first()).toBeVisible()
  const first = await canvasFrame(page)
  await expect.poll(async () => first.equals(await canvasFrame(page)), { message: 'canvas stays still' }).toBe(false)
}

export async function expectCanvasStill(page: Page) {
  await expect(page.locator('.plate-sheet[data-ready] > canvas').first()).toBeVisible()
  await expect(async () => {
    const first = await canvasFrame(page)
    for (let frame = 0; frame < 4; frame++) {
      expect(first.equals(await canvasFrame(page)), 'canvas moves').toBe(true)
    }
  }).toPass({ timeout: 5000 })
}

const settleColors = (page: Page) =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame)
    const changes = document.getAnimations().filter((animation) => animation instanceof CSSTransition)
    await Promise.allSettled(changes.map(({ finished }) => finished))
  })

// Everything in dark, then only the colours in light.
export async function expectAccessible(page: Page) {
  // Preloading fetches the font styles, which the policy of the page refuses.
  const { violations } = await new AxeBuilder({ page }).options({ preload: false }).analyze()
  await page.emulateMedia({ colorScheme: 'light' })
  await settleColors(page)
  const light = await new AxeBuilder({ page }).options({ preload: false, runOnly: ['color-contrast'] }).analyze()
  await page.emulateMedia({ colorScheme: 'dark' })
  await settleColors(page)
  const serious = [...violations, ...light.violations].filter(({ impact }) => impact === 'serious' || impact === 'critical')
  expect(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(' | ')}`)).toEqual([])
}

export async function pressEnterWhileComposing(field: Locator, composing: string) {
  const page = field.page()
  const keyboard = await page.context().newCDPSession(page)
  await field.focus()
  await keyboard.send('Input.imeSetComposition', {
    text: composing,
    selectionStart: composing.length,
    selectionEnd: composing.length,
  })
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 }
  await keyboard.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...enter })
  await keyboard.send('Input.insertText', { text: composing })
  await keyboard.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter })
  await keyboard.detach()
}
