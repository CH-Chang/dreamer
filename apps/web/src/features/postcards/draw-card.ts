import type { DreamView } from '@dreamer/core'
import { engrave } from '../../shared/engraving'
import { loadMedia } from '../../shared/media/media-cache'
import { dreamCover } from '../dreams/dream-cover'

export type CardShape = 'postcard' | 'bookplate'

interface Card {
  shape: CardShape
  dream: DreamView
  comicUrl: string | undefined
  owner: string
}

// Pixels at 300 dpi: 148 x 100 mm and 80 x 120 mm.
const LONG = 1748
const SHORT = 1181
const BOOKPLATE = [945, 1417] as const
const MARGIN = 70
const SCALE = 2

const graphemes = new Intl.Segmenter('zh-Hant')

function fitted(context: CanvasRenderingContext2D, text: string, width: number) {
  if (context.measureText(text).width <= width) return text
  const parts = [...graphemes.segment(text)].map(({ segment }) => segment)
  while (parts.length && context.measureText(`${parts.join('')}…`).width > width) parts.pop()
  return `${parts.join('')}…`
}

const dayOf = (date: string) => date.split('-').map(Number).join('.')

export function drawCard({ shape, dream, comicUrl, owner }: Card) {
  let cancel = () => {}
  let isCancelled = false

  async function paint(): Promise<Blob> {
    const comic = shape === 'postcard' && comicUrl ? await createImageBitmap(await loadMedia(comicUrl)) : null
    const isUpright = comic !== null && comic.height > comic.width
    const [width, height] = shape === 'bookplate' ? BOOKPLATE : isUpright ? [SHORT, LONG] : [LONG, SHORT]
    const footer = shape === 'bookplate' ? 300 : 150
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')!
    const style = getComputedStyle(document.documentElement)
    const colour = (name: string) => style.getPropertyValue(`--color-${name}`).trim()
    const family = style.getPropertyValue('--font-sans')
    const title = dream.title || '無標題'

    context.fillStyle = colour('ground-950')
    context.fillRect(0, 0, width, height)

    const box = { width: width - MARGIN * 2, height: height - MARGIN * 2 - footer }
    if (comic) {
      const fit = Math.min(box.width / comic.width, box.height / comic.height)
      const [w, h] = [comic.width * fit, comic.height * fit]
      context.drawImage(comic, (width - w) / 2, MARGIN + (box.height - h) / 2, w, h)
      comic.close()
    } else {
      const engraving = engrave(dreamCover(dream), dream.id, box.width, box.height, SCALE)
      cancel = engraving.cancel
      if (isCancelled) cancel()
      context.drawImage(await engraving.finished, MARGIN, MARGIN)
    }

    // A font that cannot load leaves the one of the system.
    await document.fonts.load(`500 56px ${family}`, `${title}${owner}夢貘的藏書`).catch(() => undefined)
    context.textBaseline = 'middle'
    const write = (text: string, x: number, y: number, size: number, name: string, room: number) => {
      context.font = `${size > 40 ? 500 : 400} ${size}px ${family}`
      context.fillStyle = colour(name)
      context.fillText(fitted(context, text, room), x, y)
    }

    if (shape === 'bookplate') {
      context.strokeStyle = colour('accent')
      context.lineWidth = 3
      context.strokeRect(MARGIN / 2, MARGIN / 2, width - MARGIN, height - MARGIN)
      context.textAlign = 'center'
      write(`${owner}的藏書`, width / 2, height - MARGIN - 190, 60, 'fore', box.width)
      write(title, width / 2, height - MARGIN - 95, 36, 'fore-dim', box.width)
      write('夢貘', width / 2, height - MARGIN - 30, 28, 'accent', box.width)
    } else {
      const line = height - MARGIN - 45
      write(title, MARGIN, line, 52, 'fore', box.width - 380)
      context.textAlign = 'right'
      write(`${dayOf(dream.date)}　夢貘`, width - MARGIN, line, 34, 'fore-dim', 360)
    }

    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty picture'))), 'image/png'),
    )
  }

  return {
    finished: paint(),
    cancel: () => {
      isCancelled = true
      cancel()
    },
  }
}
