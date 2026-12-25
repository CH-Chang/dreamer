import { isWaitingForVideo, type ArtworkKind, type ArtworkView, type DreamView } from '@dreamer/core'
import { useEffect } from 'react'
import { prepareGoogle } from '../../app/google-access'
import { useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { useGenerations, type Generation } from '../../stores/generations'
import { gateway } from '../../stores/session'
import { forgetArtwork, rememberArtwork } from './artwork-cache'
import { abandonArtwork, continueGeneration, generateArtwork, resumeVideo } from './generation'

export const kindNames: Record<ArtworkKind, string> = { comic: '漫畫', video: '影片' }

export const isShown = ({ status, url }: ArtworkView) => status === 'done' && url !== ''

const isEnded = (artwork: ArtworkView) => isShown(artwork) || artwork.status === 'lost'

const isLatestOfKind = (artwork: ArtworkView, artworks: ArtworkView[]) =>
  artworks.find(({ kind }) => kind === artwork.kind) === artwork

export interface Progress {
  artwork: ArtworkView
  generation: Generation | undefined
}

export function useArtworks(dreamId: string, isOwner: boolean) {
  const { data: artworks, ...resource } = useResource(`artworks/${dreamId}`, () => gateway().artworks.list(dreamId))
  const generations = useGenerations()

  useEffect(() => {
    if (isOwner) artworks?.forEach(resumeVideo)
  }, [artworks, isOwner])

  return {
    ...resource,
    loaded: artworks !== undefined,
    finished: artworks?.filter(isShown) ?? [],
    lost: artworks?.filter(({ status }) => status === 'lost') ?? [],
    unfinished: (artworks ?? [])
      .filter((artwork, _, all) => !isEnded(artwork) && (artwork.status === 'generating' || isLatestOfKind(artwork, all)))
      .map((artwork): Progress => ({ artwork, generation: generations[artwork.id] })),
  }
}

export function useGenerate(dream: DreamView) {
  useEffect(() => {
    prepareGoogle().catch(() => undefined)
  }, [])
  return useAction((kind: ArtworkKind) => generateArtwork(dream, kind))
}

export const useUnfinishedActions = () => ({
  resume: useAction(continueGeneration),
  abandon: useAction(abandonArtwork),
})

export const useLostActions = () => ({
  restore: useAction(async (artwork: ArtworkView) => rememberArtwork(await gateway().artworks.restore(artwork.id))),
  remove: useAction(async (artwork: ArtworkView) => {
    await gateway().artworks.delete(artwork.id)
    forgetArtwork(artwork)
  }),
})

export const useUsage = (kind: ArtworkKind) => useResource(`usage/${kind}`, () => gateway().artworks.usage(kind))

export const useMyArtworks = () => useResource('artworks-mine', () => gateway().artworks.listMine())

const RESUME_PAUSE_MS = 60_000

export function useResumedVideos() {
  const { data: artworks, reload } = useMyArtworks()

  useEffect(() => {
    artworks?.filter(isWaitingForVideo).forEach(resumeVideo)
  }, [artworks])

  useEffect(() => {
    let checkedAt = Date.now()
    const onReturn = () => {
      if (document.visibilityState !== 'visible' || Date.now() - checkedAt < RESUME_PAUSE_MS) return
      checkedAt = Date.now()
      reload()
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [reload])
}
