import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const app = resolve(import.meta.dirname, '..')
const root = resolve(app, '../..')
const [task] = process.argv.slice(2)

if (existsSync(join(app, '.env'))) process.loadEnvFile(join(app, '.env'))

for (const name of ['VITE_API_BASE_URL', 'VITE_SITE_URL', 'VITE_GOOGLE_CLIENT_ID']) {
  if (!process.env[name]) throw new Error(`Set ${name} in the environment or apps/mobile/.env`)
}

function run(command, cwd) {
  const { status } = spawnSync(command, {
    cwd,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, BASE_PATH: '/', VITE_STANDALONE: 'true' },
  })
  if (status !== 0) process.exit(status ?? 1)
}

run('npm run build -w @dreamer/web', root)
run('npx cap sync android', app)
if (task) {
  const gradle = process.platform === 'win32' ? 'gradlew.bat' : 'sh ./gradlew'
  run(`${gradle} ${task} --no-daemon --console=plain`, join(app, 'android'))
}
