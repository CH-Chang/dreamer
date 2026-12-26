import { useEffect, useRef } from 'react'
import { useTheme } from '../../stores/theme'
import { reportSlowDrawing } from '../ui/motion/calm'
import { openPress, type Press, readInk, type Work } from './press'
import { canDraw, draw } from './queue'

interface Props {
  name: string
  cut: (press: Press) => Work<unknown>
  className: string
  size?: [width: number, height: number]
  fade?: (x: number, y: number) => number
}

const MOST_PIXELS = 12e6
const SIZE_STEP = 16

const prints = new Map<string, HTMLCanvasElement>()
let pixels = 0

const areaOf = ({ width, height }: HTMLCanvasElement) => width * height

function keep(key: string, print: HTMLCanvasElement) {
  prints.set(key, print)
  pixels += areaOf(print)
  for (const [oldest, old] of prints) {
    if (pixels <= MOST_PIXELS || old === print) return
    prints.delete(oldest)
    pixels -= areaOf(old)
  }
}

function recall(key: string) {
  const print = prints.get(key)
  if (print) {
    prints.delete(key)
    prints.set(key, print)
  }
  return print
}

function copy(print: HTMLCanvasElement, canvas: HTMLCanvasElement) {
  canvas.width = print.width
  canvas.height = print.height
  canvas.getContext('2d')?.drawImage(print, 0, 0)
  canvas.dataset.ready = ''
}

const stepped = (length: number) => Math.ceil(length / SIZE_STEP) * SIZE_STEP

// A still picture, drawn when it comes near the screen and let go when it is far away.
export function Print({ name, cut, className, size, fade }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ cut, size, fade })
  const theme = useTheme((state) => state.theme)
  latest.current = { cut, size, fade }

  useEffect(() => {
    const target = canvas.current
    if (!canDraw || !target) return
    let isNear = false
    let shown = ''
    let cancel = () => {}
    let frame = 0

    function show(target: HTMLCanvasElement) {
      const { offsetWidth, offsetHeight } = target
      if (!isNear || !offsetWidth || !offsetHeight) return
      const { cut, fade, size = [stepped(offsetWidth), stepped(offsetHeight)] } = latest.current
      const key = `${name} ${theme} ${size}`
      if (key === shown) return
      cancel()
      shown = key
      const kept = recall(key)
      if (kept) return copy(kept, target)
      const print = document.createElement('canvas')
      const press = openPress(print, ...size, readInk(), fade)
      if (!press) return reportSlowDrawing()
      cancel = draw(cut(press), () => {
        keep(key, print)
        copy(print, target)
      })
    }

    function letGo(target: HTMLCanvasElement) {
      cancel()
      shown = ''
      target.width = target.height = 0
      delete target.dataset.ready
    }

    const sight = new IntersectionObserver(
      (entries) => {
        isNear = entries.at(-1)!.isIntersecting
        if (isNear) show(target)
        else letGo(target)
      },
      { rootMargin: '600px' },
    )
    // Safari complains when the canvas changes size while it is being measured.
    const fit = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => show(target))
    })
    sight.observe(target)
    fit.observe(target)
    return () => {
      sight.disconnect()
      fit.disconnect()
      cancelAnimationFrame(frame)
      cancel()
    }
  }, [name, theme])

  return (
    <span className={className} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}
