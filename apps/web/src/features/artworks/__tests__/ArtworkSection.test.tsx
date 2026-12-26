import { save, type ArtworkKind, type DreamView } from '@dreamer/core'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { ArtworkSection } from '../ArtworkSection'
import { useArtworks } from '../use-artworks'

vi.mock('../../../app/google-access', () => ({ prepareGoogle: async () => {} }))
vi.mock('../../../shared/media/use-media-url', () => ({
  useMediaUrl: () => ({ src: 'blob:picture', loading: false, progress: 1, error: null, retry: () => {} }),
}))
const generateArtwork = vi.hoisted(() => vi.fn(async () => true))
vi.mock('../generation', () => ({
  generateArtwork,
  continueGeneration: vi.fn(),
  abandonArtwork: vi.fn(),
  resumeVideo: vi.fn(),
}))

const Section = ({ dream }: { dream: DreamView }) => (
  <ArtworkSection dream={dream} isOwner artworks={useArtworks(dream.id, true)} />
)

describe('artwork section', () => {
  let app: ReturnType<typeof createLocalApp>
  let dream: DreamView

  const begin = (kind: ArtworkKind = 'comic') =>
    app.as('ann').artworks.begin({ dreamId: dream.id, kind, mode: 'system', withCharacter: false })

  const finish = async (kind?: ArtworkKind) => {
    const { id } = await begin(kind)
    await app.claim('ann', id)
    return app.as('ann').artworks.finish(id, 'drive://picture')
  }

  beforeEach(async () => {
    generateArtwork.mockClear()
    app = createLocalApp()
    await app.signIn('ann')
    dream = await app.dream('ann', { title: '鯨的歌' })
  })

  it('shows the print once the comic can be seen', async () => {
    await finish()
    const { container } = renderAt('/', <Section dream={dream} />)
    const picture = await screen.findByAltText('鯨的歌的漫畫')
    const card = container.querySelector('.art-print')
    expect(card).toHaveAttribute('data-blank')
    fireEvent.load(picture)
    expect(card).not.toHaveAttribute('data-blank')
  })

  it('opens the comic full screen from the keyboard', async () => {
    await finish()
    renderAt('/', <Section dream={dream} />)
    ;(await screen.findByRole('button', { name: '放大檢視' })).focus()
    await userEvent.keyboard('{Enter}')
    const viewer = screen.getByRole('dialog', { name: '漫畫' })
    expect(within(viewer).getByRole('img', { name: '鯨的歌的漫畫' })).toBeInTheDocument()
  })

  it('tells the remaining quota and starts the chosen kind', async () => {
    await finish()
    renderAt('/', <Section dream={dream} />)
    await userEvent.click(await screen.findByRole('button', { name: '生成' }))
    expect(await screen.findByText('今日還有 9 次，本月還有 59 次')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '生成影片' }))
    expect(generateArtwork).toHaveBeenCalledWith(dream, 'video')
  })

  it('stops at the daily quota', async () => {
    for (let count = 0; count < 10; count++) await finish()
    renderAt('/', <Section dream={dream} />)
    await userEvent.click(await screen.findByRole('button', { name: '生成' }))
    expect(await screen.findByText(/今日還有 0 次.*明天再來/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '生成漫畫' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '生成影片' })).toBeEnabled()
  })

  it('offers another try after a failure', async () => {
    await app.as('ann').artworks.fail((await begin()).id)
    renderAt('/', <Section dream={dream} />)
    expect(await screen.findByText(/漫畫生成失敗/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '再試一次' }))
    expect(generateArtwork).toHaveBeenCalledWith(dream, 'comic')
  })

  describe('with a lost comic', () => {
    const lose = async () => {
      const { id } = await finish()
      await app.store.commit([save('artworks', { ...(await app.store.artworks.get(id))!, status: 'lost' })])
    }

    it('explains it and keeps the record when Drive still has no file', async () => {
      await lose()
      renderAt('/', <Section dream={{ ...dream, visibility: 'private' }} />)
      expect(await screen.findByText('漫畫已遺失')).toBeInTheDocument()
      expect(screen.getByText(/這個夢現在是私人的/)).toBeInTheDocument()
      expect(screen.queryByAltText('鯨的歌的漫畫')).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: '重新檢查' }))
      expect(await screen.findByText('雲端硬碟裡還是找不到這個檔案')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: '重新生成' }))
      expect(generateArtwork).toHaveBeenCalledWith(expect.objectContaining({ id: dream.id }), 'comic')
    })

    it('shows the comic again once Drive has the file', async () => {
      await lose()
      app.files.add('drive://picture')
      renderAt('/', <Section dream={dream} />)
      await userEvent.click(await screen.findByRole('button', { name: '重新檢查' }))
      expect(await screen.findByAltText('鯨的歌的漫畫')).toBeInTheDocument()
      expect(screen.queryByText('漫畫已遺失')).not.toBeInTheDocument()
    })

    it('removes the record on request', async () => {
      await lose()
      renderAt('/', <Section dream={dream} />)
      await userEvent.click(await screen.findByRole('button', { name: '移除紀錄' }))
      await waitFor(() => expect(screen.queryByText('漫畫已遺失')).not.toBeInTheDocument())
      expect(await app.store.artworks.count()).toBe(0)
    })
  })

  it('forgets a failure once a later try worked', async () => {
    await app.as('ann').artworks.fail((await begin()).id)
    await finish()
    renderAt('/', <Section dream={dream} />)
    await screen.findByAltText('鯨的歌的漫畫')
    expect(screen.queryByText(/生成失敗/)).not.toBeInTheDocument()
  })
})
