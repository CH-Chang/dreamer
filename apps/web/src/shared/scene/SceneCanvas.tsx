import { useEffect, useRef } from 'react'
import { isCalm, reportSlowDrawing, useCalm } from '../ui/motion/calm'
import { openDrawing, type Drawing } from './drawing'
import { startScene } from './engine'

export default function SceneCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const openedRef = useRef<Drawing | null>(null)
  const still = useCalm()

  useEffect(() => {
    try {
      const drawing = openedRef.current ?? openDrawing()
      openedRef.current = null
      if (!drawing || drawing.isSoftware) reportSlowDrawing()
      if (!drawing) return
      if (isCalm() === still) return startScene(hostRef.current!, still, drawing)
      // The next render starts the scene with the same canvas.
      openedRef.current = drawing
    } catch (error) {
      reportSlowDrawing()
      console.warn('WebGL scene unavailable:', error)
    }
  }, [still])

  return <div ref={hostRef} className="absolute inset-0" />
}
