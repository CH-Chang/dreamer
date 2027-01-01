import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdSlide } from '../AdSlide'
import { AdTile } from '../AdTile'
import { adSource, allowsAds, weaveAds, type AdCard } from '../ads'

const adsIn = (count: number) =>
  weaveAds(
    Array.from({ length: count }, (_, index) => index),
    'feed',
    (slot) => `ad ${slot}`,
  ).flatMap((item, index) => (typeof item === 'number' ? [] : [index]))

const card: AdCard = { kind: 'card', sponsor: '枕頭店', title: '好枕頭', text: '睡得更沉', action: '看看', href: 'https://example.com/' }

describe('ads', () => {
  afterEach(() => vi.restoreAllMocks())

  it('stand between dreams, and stay in place as more load', () => {
    expect(adsIn(0)).toEqual([])
    expect(adsIn(3)).toEqual([])
    expect(adsIn(4)).toEqual([3])
    expect(adsIn(11)).toEqual([3])
    expect(adsIn(12)).toEqual([3, 12])
  })

  it('leave out a slot without an ad', () => {
    expect(weaveAds([1, 2, 3, 4], 'feed', () => null)).toEqual([1, 2, 3, 4])
  })

  it('stay off the page of one person', () => {
    expect(allowsAds('')).toBe(true)
    expect(allowsAds('ann')).toBe(false)
  })

  it('look for advertisers once in each place', () => {
    for (const adAt of [adSource.feed, adSource.explore]) {
      expect(adAt(0)).toMatchObject({ title: '廣告招募中', href: expect.stringMatching(/^mailto:/) })
      expect(adAt(1)).toBeNull()
    }
  })

  it('say that they are ads and mark their links', () => {
    render(
      <>
        <AdSlide ad={card} isCurrent />
        <AdTile id="ad" ad={card} />
      </>,
    )
    expect(screen.getByRole('article')).toHaveTextContent('廣告')
    for (const link of [screen.getByRole('link', { name: '看看' }), screen.getByRole('link', { name: /^廣告\s*好枕頭\s*枕頭店$/ })]) {
      expect(link).toHaveAttribute('href', card.href)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link.getAttribute('rel')).toContain('sponsored')
    }
  })

  it('give a network its own labelled frame, and take it back', () => {
    const remove = vi.fn()
    const mount = vi.fn((element: HTMLElement) => {
      element.textContent = '外部廣告'
      return remove
    })
    const { unmount } = render(<AdSlide ad={{ kind: 'frame', title: '外部', mount }} isCurrent />)
    expect(screen.getByRole('article')).toHaveTextContent('廣告外部廣告')
    unmount()
    expect(mount).toHaveBeenCalledOnce()
    expect(remove).toHaveBeenCalledOnce()
  })
})
