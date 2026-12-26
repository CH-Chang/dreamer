import { reportSlowDrawing } from '../ui/motion/calm'
import { hashOf } from '../motifs/seed'
import { type Air, CRUMB_MS, type Living, openAir } from './air'
import { BEAST_RATIO, cutBeast } from './beast-print'
import { covers } from './covers'
import { cutKey } from './emblems'
import { beastPlace, cutLandscape, type Landscape } from './landscape'
import type { Picture } from './Plate'
import { openPress, type Point, type Press, readInk, type Work } from './press'
import { draw } from './queue'
import { sceneBus } from './sceneBus'
import { clamp } from './shapes'

const FADE_MS = 950
const DIVE_MS = 520
const RESIZE_MS = 180
const PROBE_MS = 2000
const PROBE_FRAMES = 10
const SLOW_FRAME_MS = 45
const SLEEP_MS = 5000
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i

let hasProbed = false

// Where only the CPU draws, the browser refuses this context or names a software renderer.
function probeGraphics() {
  if (hasProbed) return
  hasProbed = true
  const context = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  const info = context?.getExtension('WEBGL_debug_renderer_info')
  const name = String(context?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER))
  if (!context || SOFTWARE.test(name)) reportSlowDrawing()
  context?.getExtension('WEBGL_lose_context')?.loseContext()
}

function* cutPicture(press: Press, picture: Picture, isTall: boolean): Work<Living> {
  if (picture.kind === 'dream') return yield* covers[picture.cover](press, hashOf(picture.seed) & 1023)
  if (picture.kind === 'key') return yield* cutKey(press, picture.lit ?? false)
  const now = new Date()
  const date = picture.date ? new Date(`${picture.date}T12:00`) : now
  return yield* cutLandscape(press, date, now.getHours() + now.getMinutes() / 60, isTall, picture.cover)
}

function soften({ ctx, w, h }: Press, isTall: boolean) {
  const fade = isTall ? ctx.createLinearGradient(w * 0.8, 0, w, 0) : ctx.createLinearGradient(0, h * 0.9, 0, h)
  fade.addColorStop(0, '#000')
  fade.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, w, h)
}

export function hangPlate(host: HTMLElement) {
  probeGraphics()
  let picture: Picture | null = null
  let isCalm = false
  let inSight = true
  let air: Air | null = null
  let mouth: Point | null = null
  let cancel = () => {}
  let frame = 0
  let lastTime = 0
  let frames = 0
  let slowFrames = 0
  let spent = 0
  let resizing = 0
  let size = ''

  function loop(time: number) {
    frame = requestAnimationFrame(loop)
    air?.draw(time)
    const gap = lastTime ? time - lastTime : 0
    lastTime = time
    if (!gap || gap > SLEEP_MS) return
    spent += gap
    frames++
    if (gap > SLOW_FRAME_MS) slowFrames++
    if (spent < PROBE_MS || frames < PROBE_FRAMES) return
    if (slowFrames > frames / 2) reportSlowDrawing()
    frames = slowFrames = spent = 0
  }

  function pace() {
    cancelAnimationFrame(frame)
    lastTime = 0
    const isMoving = inSight && !document.hidden && !isCalm
    if (isMoving && air) frame = requestAnimationFrame(loop)
    else air?.drawStill()
    host.style.setProperty('--plate-motion', isMoving ? 'running' : 'paused')
  }

  function print() {
    cancel()
    const w = host.clientWidth
    const h = host.clientHeight
    size = `${w} ${h}`
    if (!picture || !w || !h) return
    const shown = picture
    const isTall = innerWidth >= 768
    const ink = readInk()
    const sheet = document.createElement('div')
    const board = document.createElement('canvas')
    const sky = document.createElement('canvas')
    const press = openPress(board, w, h, ink, (x, y) =>
      isTall ? clamp((w - x) / (w * 0.26)) : clamp((h - y) / (h * 0.12)),
    )
    if (!press) return reportSlowDrawing()
    let nextMouth: Point | null = null
    const isUrgent = !host.hasChildNodes()
    sheet.className = 'plate-sheet'
    sheet.append(board)
    if (isUrgent) {
      sheet.dataset.cutting = ''
      host.append(sheet)
    }

    function* work(): Work<Living> {
      const living = yield* cutPicture(press!, shown, isTall)
      soften(press!, isTall)
      if (shown.kind === 'sky' && shown.dreams !== undefined) {
        const beast = document.createElement('canvas')
        const place = beastPlace(living as Landscape, w, h, isTall, shown.dreams)
        beast.className = 'plate-beast'
        const beastPress = openPress(beast, place.size, place.size * BEAST_RATIO, ink)
        if (beastPress) yield* cutBeast(beastPress, shown.dreams)
        beast.style.left = `${place.left}px`
        beast.style.top = `${place.top}px`
        nextMouth = [place.left + place.size * 0.88, place.top + place.size * 0.4]
        sheet.append(beast)
      }
      sheet.append(sky)
      return living
    }

    cancel = draw(
      work(),
      (living) => {
        const old = [...host.children].filter((child) => child !== sheet)
        host.append(sheet)
        sheet.getBoundingClientRect()
        sheet.dataset.ready = ''
        setTimeout(() => old.forEach((child) => child.remove()), isCalm ? 0 : FADE_MS)
        air = openAir(sky, w, h, ink, living)
        mouth = nextMouth
        pace()
      },
      { isFirst: true, isUrgent },
    )
  }

  const inside = (x: number, y: number): Point => {
    const box = host.getBoundingClientRect()
    return [clamp(x - box.left, 0, box.width), clamp(y - box.top, 0, box.height)]
  }

  const detach = sceneBus.attach({
    pulse(x, y, strength) {
      if (isCalm) return
      const from = inside(x, y)
      const reach = 40 + strength * 40
      air?.scatter(from, Math.round(3 + strength * 4), () => [
        from[0] + (Math.random() - 0.5) * reach * 2,
        from[1] + (Math.random() - 0.5) * reach,
      ])
    },
    async dive() {
      if (isCalm) return
      await new Promise<void>((done) => {
        host.animate({ transform: ['none', 'scale(1.08)'], opacity: [1, 0.4] }, { duration: DIVE_MS, easing: 'ease-in' })
        setTimeout(done, DIVE_MS)
      })
    },
    async fly(from) {
      if (isCalm || !air || !inSight || document.hidden) return
      const start = inside(from.left + from.width / 2, from.top)
      const goal: Point = mouth ?? [host.clientWidth / 2, host.clientHeight * 0.4]
      air.scatter(start, 7, () => goal)
      await new Promise((done) => setTimeout(done, CRUMB_MS + 400))
    },
  })

  const sight = new IntersectionObserver((entries) => {
    inSight = entries.at(-1)!.isIntersecting
    pace()
  })
  sight.observe(host)
  const fit = new ResizeObserver(() => {
    if (size === `${host.clientWidth} ${host.clientHeight}`) return
    clearTimeout(resizing)
    resizing = window.setTimeout(print, RESIZE_MS)
  })
  fit.observe(host)
  document.addEventListener('visibilitychange', pace)

  return {
    show(next: Picture) {
      picture = next
      print()
    },
    setCalm(next: boolean) {
      isCalm = next
      pace()
    },
    close() {
      cancel()
      cancelAnimationFrame(frame)
      clearTimeout(resizing)
      detach()
      sight.disconnect()
      fit.disconnect()
      document.removeEventListener('visibilitychange', pace)
      host.replaceChildren()
    },
  }
}
