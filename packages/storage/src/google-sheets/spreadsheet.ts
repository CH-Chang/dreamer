import type { GoogleRequest } from './client'
import { sheets, sheetTitles, type SheetTitle } from './sheets'

const spreadsheets = 'https://sheets.googleapis.com/v4/spreadsheets'
const driveFiles = 'https://www.googleapis.com/drive/v3/files'

export interface FoundSpreadsheet {
  id: string
  trashed: boolean
}

export async function findSpreadsheet(request: GoogleRequest): Promise<FoundSpreadsheet | null> {
  const query = new URLSearchParams({
    q: "appProperties has { key='dreamer' and value='diary' }",
    fields: 'nextPageToken,files(id,trashed)',
    orderBy: 'createdTime',
    pageSize: '100',
  })
  let inTrash: FoundSpreadsheet | null = null
  for (;;) {
    const { files, nextPageToken } = await request<{ files: FoundSpreadsheet[]; nextPageToken?: string }>(
      `${driveFiles}?${query}`,
    )
    const kept = files.find(({ trashed }) => !trashed)
    if (kept) return kept
    inTrash ??= files[0] ?? null
    if (!nextPageToken) return inTrash
    query.set('pageToken', nextPageToken)
  }
}

export async function createSpreadsheet(request: GoogleRequest): Promise<string> {
  const created = await request<{ id: string }>(`${driveFiles}?fields=id`, {
    name: '夢貘日記',
    mimeType: 'application/vnd.google-apps.spreadsheet',
    appProperties: { dreamer: 'diary' },
  })
  // Two devices may create one at the same moment, and both settle on the oldest.
  const found = await findSpreadsheet(request)
  return found && !found.trashed ? found.id : created.id
}

export interface Tab {
  sheetId: number
  columnCount: number
}

export type Tabs = Record<SheetTitle, Tab>

export const toCell = (stringValue: string) => (stringValue ? { userEnteredValue: { stringValue } } : {})

export const updateCells = (sheetId: number, rowIndex: number, columnIndex: number, values: string[]) => ({
  updateCells: {
    start: { sheetId, rowIndex, columnIndex },
    rows: [{ values: values.map(toCell) }],
    fields: 'userEnteredValue',
  },
})

export const batchUpdate = (request: GoogleRequest, id: string, requests: object[]) =>
  request(`${spreadsheets}/${id}:batchUpdate`, { requests })

export async function readTabs(request: GoogleRequest, id: string, titles: readonly SheetTitle[]): Promise<string[][][]> {
  const query = new URLSearchParams(titles.map((title) => ['ranges', `'${title}'`]))
  const { valueRanges } = await request<{ valueRanges: { values?: string[][] }[] }>(
    `${spreadsheets}/${id}/values:batchGet?${query}`,
  )
  return valueRanges.map(({ values = [] }) => values)
}

export async function listTabs(request: GoogleRequest, id: string): Promise<Map<string, Tab>> {
  const found = await request<{
    sheets: { properties: { title: string; sheetId: number; gridProperties: { columnCount: number } } }[]
  }>(`${spreadsheets}/${id}?fields=sheets.properties(title,sheetId,gridProperties.columnCount)`)
  return new Map(
    found.sheets.map(({ properties: { title, sheetId, gridProperties } }) => [
      title,
      { sheetId, columnCount: gridProperties.columnCount },
    ]),
  )
}

export async function prepareSpreadsheet(
  request: GoogleRequest,
  id: string,
  titles: readonly SheetTitle[] = sheetTitles,
): Promise<Tabs> {
  const tabs = await listTabs(request, id)
  const used = new Set([...tabs.values()].map(({ sheetId }) => sheetId))
  const requests: object[] = []
  let nextId = 1000
  for (const title of titles) {
    if (tabs.has(title)) continue
    while (used.has(nextId)) nextId++
    const sheetId = nextId++
    const headers = sheets[title].columns.map(([header]) => header)
    const gridProperties = { rowCount: 1000, columnCount: 26, frozenRowCount: 1 }
    requests.push({ addSheet: { properties: { sheetId, title, gridProperties } } }, updateCells(sheetId, 0, 0, headers))
    tabs.set(title, { sheetId, columnCount: gridProperties.columnCount })
  }
  if (requests.length) await batchUpdate(request, id, requests)
  return Object.fromEntries(tabs) as Tabs
}
