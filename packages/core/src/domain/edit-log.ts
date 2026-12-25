import type { EditLog } from './entities'
import { MAX_TEXT_LENGTH } from './validation'

export function fitChanges(changes: EditLog['changes']): EditLog['changes'] {
  let fitted = changes
  for (let max = MAX_TEXT_LENGTH / 2; JSON.stringify(fitted).length > MAX_TEXT_LENGTH; max = Math.floor(max / 2)) {
    const cut = (text: string) => (text.length > max ? `${text.slice(0, max)}…` : text)
    fitted = Object.fromEntries(
      Object.entries(changes).map(([field, { from, to }]) => [field, { from: cut(from), to: cut(to) }]),
    )
  }
  return fitted
}
