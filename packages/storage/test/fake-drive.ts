import { createFakeGoogle } from './fake-google'

interface DriveFile {
  id: string
  owner: string
  appProperties: Record<string, string>
  trashed: boolean
  sheets: ReturnType<typeof createFakeGoogle>
}

const tokenOf = (init: RequestInit) => new Headers(init.headers).get('Authorization')?.replace('Bearer ', '') ?? ''

export function createFakeDrive(accountOf: (token: string) => string | null = (token) => token) {
  const files: DriveFile[] = []

  const fetcher = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input)
    const owner = accountOf(tokenOf(init))
    if (!owner) return new Response(null, { status: 401 })
    const own = files.filter((file) => file.owner === owner)

    if (url.hostname === 'sheets.googleapis.com') {
      const id = url.pathname.split('/')[3].split(':')[0]
      const file = own.find((candidate) => candidate.id === id)
      return file ? file.sheets.fetcher(input, init) : new Response(null, { status: 404 })
    }
    if (url.pathname === '/drive/v3/about') {
      return Response.json({ user: { displayName: owner, emailAddress: `${owner}@e2e.test`, permissionId: owner } })
    }
    if (url.pathname !== '/drive/v3/files') return new Response(null, { status: 404 })
    if (init.body) {
      const { appProperties = {} } = JSON.parse(init.body as string)
      const id = crypto.randomUUID()
      files.push({ id, owner, appProperties, trashed: false, sheets: createFakeGoogle() })
      return Response.json({ id })
    }
    const [, key, value] = /key='(\w+)' and value='(\w+)'/.exec(url.searchParams.get('q')!)!
    return Response.json({
      files: own
        .filter(({ appProperties }) => appProperties[key] === value)
        .map(({ id, trashed }) => ({ id, trashed })),
    })
  }) as unknown as typeof fetch

  return { fetcher, files }
}
