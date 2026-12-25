import './shared-picture.css'

// One element at a time is the picture that travels between a gallery and the feed.
let holder: HTMLElement | null = null
let shownDream: string | null = null

export function lendPicture(element: HTMLElement) {
  if (holder) holder.style.viewTransitionName = ''
  holder = element
  element.style.viewTransitionName = 'dream-picture'
}

export const rememberShownDream = (id: string) => {
  shownDream = id
}

export function lendShownPicture(tileOf: (id: string) => HTMLElement | null) {
  const tile = shownDream && tileOf(shownDream)
  shownDream = null
  if (!tile) return
  const { top, bottom } = tile.getBoundingClientRect()
  if (bottom > 0 && top < window.innerHeight) lendPicture(tile)
}
