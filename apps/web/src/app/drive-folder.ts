import type { ArtworkKind } from '@dreamer/core'
import { RequestError } from '../shared/errors'
import { onAccountChange } from '../stores/session'
import { useStoragePlace } from '../stores/storage-place'
import { drive, DRIVE_FILES, sendJson } from './drive-request'

export type Subfolder = ArtworkKind | 'message'
export type FolderLayout = 'together' | 'split'

export interface FolderChoice {
  name: string
  layout: FolderLayout
}

export interface MediaFolder extends FolderChoice {
  id: string
  link: string
  trashed: boolean
  chosenAt: string
}

interface DriveFolder {
  id: string
  name: string
  webViewLink: string
  trashed: boolean
  appProperties?: Record<string, string>
}

export const defaultChoice: FolderChoice = { name: '夢貘', layout: 'together' }

const FOLDER_TYPE = 'application/vnd.google-apps.folder'
const FIELDS = 'id,name,webViewLink,trashed,appProperties'
const subfolderNames: Record<Subfolder, string> = { comic: '漫畫', video: '影片', message: '私訊' }

// Drive can list a new folder late, so the one in use is remembered.
let known: MediaFolder | null = null
onAccountChange(() => {
  known = null
})

const toFolder = ({ id, name, webViewLink, trashed, appProperties = {} }: DriveFolder): MediaFolder => ({
  id,
  name,
  link: webViewLink,
  trashed,
  layout: appProperties.layout === 'split' ? 'split' : 'together',
  chosenAt: appProperties.chosen ?? '',
})

const marked = (key: string, value: string) => `appProperties has { key='${key}' and value='${value}' }`

async function search(...conditions: string[]): Promise<DriveFolder[]> {
  const query = new URLSearchParams({
    q: [`mimeType='${FOLDER_TYPE}'`, `'me' in owners`, ...conditions].join(' and '),
    fields: `files(${FIELDS})`,
    orderBy: 'createdTime desc',
    pageSize: '100',
  })
  return (await (await drive(`${DRIVE_FILES}?${query}`)).json()).files
}

const create = async (body: object): Promise<DriveFolder> =>
  (await sendJson('POST', `${DRIVE_FILES}?fields=${FIELDS}`, { ...body, mimeType: FOLDER_TYPE })).json()

const update = async (id: string, body: object): Promise<DriveFolder> =>
  (await sendJson('PATCH', `${DRIVE_FILES}/${id}?fields=${FIELDS}`, body)).json()

async function read(id: string): Promise<DriveFolder | null> {
  try {
    return await (await drive(`${DRIVE_FILES}/${id}?fields=${FIELDS}`)).json()
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null
    throw error
  }
}

// Only a folder the person has confirmed carries the time of the choice.
const chosen = (layout?: FolderLayout) => ({
  dreamer: 'media',
  chosen: new Date().toISOString(),
  ...(layout && { layout }),
})

const createFolder = async (name: string, appProperties: Record<string, string>) =>
  (known = toFolder(await create({ name, appProperties })))

const updateFolder = async (id: string, body: object) => (known = toFolder(await update(id, body)))

export async function listMediaFolders(): Promise<MediaFolder[]> {
  const folders = await search(marked('dreamer', 'media'))
  if (known && !folders.some(({ id }) => id === known!.id)) {
    const latest = await read(known.id)
    if (latest) folders.push(latest)
  }
  return folders.map(toFolder).sort((a, b) => b.chosenAt.localeCompare(a.chosenAt))
}

async function findOrCreate(): Promise<MediaFolder> {
  const [newest] = await listMediaFolders()
  if (newest && !newest.trashed) return (known = newest)
  const lost = newest ?? known
  if (lost) {
    const folder = await createFolder(lost.name, lost.chosenAt ? chosen(lost.layout) : { dreamer: 'media' })
    useStoragePlace.setState({ replacedBy: folder.name })
    return folder
  }
  // Folders from before the mark are known only by their name.
  const [unmarked] = await search(`name='${defaultChoice.name}'`, 'trashed=false')
  const appProperties = { dreamer: 'media' }
  return unmarked ? updateFolder(unmarked.id, { appProperties }) : createFolder(defaultChoice.name, appProperties)
}

async function findSubfolder(home: string, kind: Subfolder): Promise<string> {
  const [found] = await search(marked('dreamer', kind), marked('home', home), 'trashed=false')
  if (found) return found.id
  return (await create({ name: subfolderNames[kind], parents: [home], appProperties: { dreamer: kind, home } })).id
}

let last: Promise<unknown> = Promise.resolve()

// One at a time, so an upload and a choice made meanwhile cannot create two folders.
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work)
  last = next
  return next
}

export const findUploadFolder = (kind?: Subfolder) =>
  inTurn(async () => {
    const { id, layout } = await findOrCreate()
    return kind === 'message' || (kind && layout === 'split') ? findSubfolder(id, kind) : id
  })

export const saveFirstChoice = ({ name, layout }: FolderChoice) =>
  inTurn(async () => updateFolder((await findOrCreate()).id, { name, appProperties: chosen(layout) }))

export const changeFolder = (id: string, { name, layout }: Partial<FolderChoice>) =>
  inTurn(() => updateFolder(id, { name, appProperties: chosen(layout) }))

export const startNewFolder = ({ name, layout }: FolderChoice) => inTurn(() => createFolder(name, chosen(layout)))

// Also the way in for a folder picked with Google Picker, once that is set up.
export const switchFolder = (id: string) => inTurn(() => updateFolder(id, { appProperties: chosen() }))
