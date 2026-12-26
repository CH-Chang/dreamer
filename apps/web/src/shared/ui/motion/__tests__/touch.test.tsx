import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { answerTouch } from '../touch'

const animate = vi.fn()

beforeAll(() => {
  answerTouch()
  HTMLElement.prototype.animate = animate
  HTMLElement.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 200, 40)
})

beforeEach(() => animate.mockClear())

const press = (element: HTMLElement) => fireEvent.pointerDown(element, { button: 0, clientX: 50, clientY: 10 })

it('spreads ink from the point of touch', () => {
  render(<button className="btn">儲存</button>)
  const button = screen.getByRole('button')
  press(button)
  expect(button.style.getPropertyValue('--x')).toBe('25%')
  expect(button.style.getPropertyValue('--y')).toBe('25%')
  expect(animate).toHaveBeenCalledOnce()
})

it('answers the keyboard from the middle', () => {
  render(<button className="btn">儲存</button>)
  const button = screen.getByRole('button')
  press(button)
  fireEvent.keyDown(button, { key: 'Enter' })
  expect(button.style.getPropertyValue('--x')).toBe('')
  expect(animate).toHaveBeenCalledTimes(2)
})

it('starts the line of a field where it was pressed, without ink', () => {
  render(<input className="field" aria-label="名稱" />)
  const field = screen.getByRole('textbox')
  press(field)
  expect(field.style.getPropertyValue('--x')).toBe('25%')
  expect(animate).not.toHaveBeenCalled()
})

it('leaves disabled controls and links inside a choice alone', () => {
  render(
    <>
      <fieldset disabled>
        <button className="btn">送出</button>
      </fieldset>
      <button className="btn" aria-disabled="true">
        等待
      </button>
      <label className="option">
        <input type="checkbox" />
        <a href="/terms">條款</a>
      </label>
    </>,
  )
  for (const button of screen.getAllByRole('button')) press(button)
  press(screen.getByRole('link'))
  expect(animate).not.toHaveBeenCalled()
})
