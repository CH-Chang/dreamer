import { writeFileSync } from 'node:fs'
import { migrations } from '@dreamer/storage/sql'

for (const [name, statements] of Object.entries(migrations)) {
  writeFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), `${statements.join(';\n')};\n`)
}
