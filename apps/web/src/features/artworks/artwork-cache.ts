import type { ArtworkView } from '@dreamer/core'
import { onMediaGone } from '../../shared/media/media-cache'
import { changeResource, refreshResources } from '../../shared/resource'

const place = (artwork: ArtworkView) => (artworks: ArtworkView[]) =>
  artworks.some(({ id }) => id === artwork.id)
    ? artworks.map((current) => (current.id === artwork.id ? artwork : current))
    : [artwork, ...artworks]

export function rememberArtwork(artwork: ArtworkView) {
  changeResource(`artworks/${artwork.dream_id}`, place(artwork))
  changeResource('artworks-mine', place(artwork))
  refreshResources('usage/')
}

export function forgetArtwork(artwork: ArtworkView) {
  const without = (artworks: ArtworkView[]) => artworks.filter(({ id }) => id !== artwork.id)
  changeResource(`artworks/${artwork.dream_id}`, without)
  changeResource('artworks-mine', without)
}

let refreshing: ReturnType<typeof setTimeout> | undefined

// A gallery can find many files gone at once, and one refresh covers them all.
onMediaGone(() => {
  clearTimeout(refreshing)
  refreshing = setTimeout(() => refreshResources('artworks', 'dream', 'history/', 'author/'), 300)
})

export const refreshArtworks = (dreamId: string) => refreshResources(`artworks/${dreamId}`, 'artworks-mine', 'usage/')
