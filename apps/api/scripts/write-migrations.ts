import { existsSync, writeFileSync } from 'node:fs'
import { migrations } from '@dreamer/storage/sql'

for (const [name, statements] of Object.entries(migrations)) {
  const file = new URL(`../migrations/${name}.sql`, import.meta.url)
  if (!existsSync(file)) writeFileSync(file, `${statements.join(';\n')};\n`)
}
