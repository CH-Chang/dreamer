import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Moon, OmenAvatar, Sigil, TarotCard } from '..'

const markup = (seed: string) => render(<Sigil seed={seed} />).container.innerHTML

describe('motifs', () => {
  it('draws the same sigil for the same tag and another for another tag', () => {
    expect(markup('海邊')).toBe(markup('海邊'))
    expect(markup('海邊')).not.toBe(markup('考試'))
  })

  it('circles the moon with at most three small moons', () => {
    const { container } = render(<Moon fill={0.5} orbit={7} />)
    expect(container.querySelectorAll('.moon-orbit')).toHaveLength(3)
  })

  it('replaces a broken picture with the omen', () => {
    const { container } = render(<OmenAvatar seed="ann" src="https://example.com/a.png" name="ann" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.omen')).toBeInTheDocument()
  })

  it('keeps the hidden side of a card out of reach', () => {
    const sides = (flipped: boolean) => <TarotCard front={<p>正面</p>} back={<p>背面</p>} flipped={flipped} />
    const { rerender } = render(sides(false))
    expect(screen.getByText('背面').parentElement).toHaveAttribute('inert')
    rerender(sides(true))
    expect(screen.getByText('正面').parentElement).toHaveAttribute('inert')
    expect(screen.getByText('背面').parentElement).not.toHaveAttribute('inert')
  })
})
