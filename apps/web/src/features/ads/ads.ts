import { FOLLOWING } from '../public-dreams/public-dreams'
import { recruiting } from './recruiting'

// Drawn by this site in the look of a dream.
export interface AdCard {
  kind: 'card'
  sponsor: string
  title: string
  text: string
  action: string
  href: string
  // Served by this site; the content policy refuses pictures from elsewhere.
  image?: string
}

// Drawn by an ad network inside a slide that this site provides.
export interface AdFrame {
  kind: 'frame'
  title: string
  // Fills the element and returns what removes it again.
  mount: (element: HTMLElement) => () => void
}

// Asked while rendering: a slot gets the same answer every time, and null leaves it out.
export interface AdSource {
  feed: (slot: number) => AdCard | AdFrame | null
  explore: (slot: number) => AdCard | null
}

export const adSource: AdSource = recruiting

export interface AdSlot<Ad> {
  id: string
  ad: Ad
}

const rhythms = {
  feed: { first: 3, every: 8 },
  explore: { first: 6, every: 24 },
}

// The page of one person holds only that person's dreams.
export const allowsAds = (author: string) => author === '' || author === FOLLOWING

// An ad always stands between two dreams, so loading more never moves one.
export function weaveAds<Item, Ad>(
  items: Item[],
  place: keyof typeof rhythms,
  adAt: (slot: number) => Ad | null,
): (Item | AdSlot<Ad>)[] {
  const { first, every } = rhythms[place]
  return items.flatMap((item, index): (Item | AdSlot<Ad>)[] => {
    const slot = (index + 1 - first) / every
    const isSlot = slot >= 0 && Number.isInteger(slot) && index < items.length - 1
    const ad = isSlot ? adAt(slot) : null
    return ad ? [item, { id: `ad-${place}-${slot}`, ad }] : [item]
  })
}
