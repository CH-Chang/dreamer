import { createFakeGoogle } from './fake-google'

interface DriveFile {
  id: string
  owner: string
  name: string
  mimeType: string
  parents: string[]
  appProperties: Record<string, string>
  trashed: boolean
  sheets: ReturnType<typeof createFakeGoogle>
}

const matches = ({ name, mimeType, parents, trashed, appProperties }: DriveFile, query: string) =>
  [...query.matchAll(/key='([^']+)' and value='([^']+)'/g)].every(([, key, value]) => appProperties[key] === value) &&
  [...query.matchAll(/'([^']+)' in parents/g)].every(([, parent]) => parents.includes(parent)) &&
  (/\bname='([^']+)'/.exec(query)?.[1] ?? name) === name &&
  (/\bmimeType='([^']+)'/.exec(query)?.[1] ?? mimeType) === mimeType &&
  !(trashed && query.includes('trashed=false'))

function describe(file: DriveFile, { searchParams }: URL) {
  const wanted = searchParams.get('fields')?.match(/\w+/g) ?? ['id']
  const known = { ...file, webViewLink: `https://drive.google.com/drive/folders/${file.id}` }
  return Object.fromEntries(Object.entries(known).filter(([name]) => wanted.includes(name)))
}

const tokenOf = (init: RequestInit) => new Headers(init.headers).get('Authorization')?.replace('Bearer ', '') ?? ''

export function createFakeDrive(accountOf: (token: string) => string | null = (token) => token) {
  const files: DriveFile[] = []

  const add = (owner: string, input: Partial<DriveFile>) => {
    const file: DriveFile = {
      name: '',
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['root'],
      appProperties: {},
      trashed: false,
      ...input,
      id: crypto.randomUUID(),
      owner,
      sheets: createFakeGoogle(),
    }
    files.push(file)
    return file
  }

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
    const [, fileId] = /^\/drive\/v3\/files\/([^/]+)$/.exec(url.pathname) ?? []
    if (fileId) {
      const file = own.find(({ id }) => id === fileId)
      if (!file) return new Response(null, { status: 404 })
      if (init.method === 'PATCH') {
        const { appProperties, ...changes } = JSON.parse(init.body as string)
        Object.assign(file, changes, { appProperties: { ...file.appProperties, ...appProperties } })
      }
      return Response.json(describe(file, url))
    }
    if (url.pathname !== '/drive/v3/files') return new Response(null, { status: 404 })
    if (init.body) {
      return Response.json(describe(add(owner, JSON.parse(init.body as string)), url))
    }
    const query = url.searchParams.get('q')!
    return Response.json({ files: own.filter((file) => matches(file, query)).map((file) => describe(file, url)) })
  }) as unknown as typeof fetch

  return { fetcher, files, add }
}
