import { useEffect, useRef } from 'react'
import { useTheme } from '../../stores/theme'
import { useCalm } from '../ui/motion/calm'
import type { CoverKind } from './cover-of'
import { hangPlate } from './plate-view'
import { canDraw } from './queue'

export type Picture =
  | { kind: 'sky'; cover?: CoverKind; dreams?: number; date?: string }
  | { kind: 'dream'; cover: CoverKind; seed: string }
  | { kind: 'key'; lit?: boolean }

export function Plate({ picture, className = '' }: { picture: Picture; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<ReturnType<typeof hangPlate>>(undefined)
  const theme = useTheme((state) => state.theme)
  const calm = useCalm()
  const shown = JSON.stringify(picture)

  useEffect(() => {
    if (!canDraw || !host.current) return
    view.current = hangPlate(host.current)
    return () => view.current?.close()
  }, [])
  useEffect(() => view.current?.setCalm(calm), [calm])
  useEffect(() => view.current?.show(JSON.parse(shown) as Picture), [shown, theme])

  return <div ref={host} className={`plate ${className}`} aria-hidden="true" />
}
