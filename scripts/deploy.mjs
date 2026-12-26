import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const api = resolve(root, 'apps/api')
const dist = resolve(root, 'apps/web/dist')
const [target] = process.argv.slice(2)

const run = (command, cwd = root, env = {}) =>
  execSync(command, { cwd, stdio: 'inherit', env: { ...process.env, ...env } })

function build(env, headers = readFileSync(resolve(api, '_headers'), 'utf8')) {
  run('npm run build:web', root, { BASE_PATH: '/', ...env })
  writeFileSync(resolve(dist, '_headers'), headers)
}

const targets = {
  worker() {
    build()
    run('npx wrangler d1 migrations apply dreamer --remote', api)
    run('npx wrangler deploy', api)
  },
  pages() {
    const { routes, vars } = JSON.parse(readFileSync(resolve(api, 'wrangler.jsonc'), 'utf8'))
    // People may enter the address of any server here.
    const headers = readFileSync(resolve(api, '_headers'), 'utf8').replace(
      "connect-src 'self'",
      "connect-src 'self' https: wss: http://localhost:* ws://localhost:* http://127.0.0.1:* ws://127.0.0.1:*",
    )
    build(
      {
        VITE_STANDALONE: 'true',
        VITE_API_BASE_URL: `https://${routes[0].pattern}`,
        VITE_GOOGLE_CLIENT_ID: vars.GOOGLE_CLIENT_IDS.split(',')[0],
      },
      headers,
    )
    // Without it a missing script falls back to index.html, which the cache header would keep for a year.
    writeFileSync(resolve(dist, 'assets/404.html'), '404')
    run('npx wrangler pages deploy apps/web/dist --project-name=dreamer --branch=main')
  },
}

if (!targets[target]) throw new Error('Choose worker or pages')
targets[target]()
