import { hashOf } from '../motifs/seed'
import type { CoverKind } from './cover-of'
import { covers } from './covers'
import { Print } from './Print'

export function Cover({ kind, seed, className = '' }: { kind: CoverKind; seed: string; className?: string }) {
  const number = hashOf(seed) & 1023
  return (
    <Print
      name={`${kind} ${number}`}
      cut={(press) => covers[kind](press, number)}
      className={`cover ${number % 2 ? 'cover-mirrored' : ''} ${className}`}
    />
  )
}
