import type { OmenKey } from '@dreamer/core'
import { Sigil } from '../../shared/motifs'
import { omenName } from './names'

export const Omens = ({ label, omens }: { label: string; omens: OmenKey[] }) =>
  omens.length > 0 && (
    <ul aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1">
      {omens.map((omen) => (
        <li key={omen} className="chip">
          <Sigil seed={omenName(omen)} />
          {omenName(omen)}
        </li>
      ))}
    </ul>
  )
