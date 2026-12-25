import type { ArtworkView } from '@dreamer/core'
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

export const refreshArtworks = (dreamId: string) => refreshResources(`artworks/${dreamId}`, 'artworks-mine', 'usage/')
