import { useEffect, useRef } from 'react'
import { useReducedMotionSafe } from '../ui/motion/useReducedMotionSafe'
import { startScene } from './engine'

export default function SceneCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const still = useReducedMotionSafe()

  useEffect(() => {
    try {
      return startScene(hostRef.current!, still)
    } catch (error) {
      console.warn('WebGL scene unavailable:', error)
    }
  }, [still])

  return <div ref={hostRef} className="absolute inset-0" />
}
