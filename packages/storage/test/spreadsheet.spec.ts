import { save } from '@dreamer/core'
import { describe, expect, it } from 'vitest'
import {
  createGoogleRequest,
  createSheetsStore,
  createSpreadsheet,
  findSpreadsheet,
  prepareSpreadsheet,
  type GoogleRequest,
} from '../src/google-sheets'
import { dream } from './entities'
import { createFakeDrive } from './fake-drive'

const open = (drive: ReturnType<typeof createFakeDrive>, owner = 'ann') =>
  createGoogleRequest(async () => owner, drive.fetcher)

describe('the spreadsheet of a person', () => {
  it('is created once and found again', async () => {
    const drive = createFakeDrive()
    const request = open(drive)
    expect(await findSpreadsheet(request)).toBeNull()
    const id = await createSpreadsheet(request)
    expect(await findSpreadsheet(request)).toEqual({ id, trashed: false })
    expect(await findSpreadsheet(open(drive, 'bob'))).toBeNull()
  })

  it('settles on the oldest when two devices create it at once', async () => {
    const request = open(createFakeDrive())
    const [first, second] = await Promise.all([createSpreadsheet(request), createSpreadsheet(request)])
    expect(first).toBe(second)
  })

  it('prefers a kept spreadsheet and reports one in the trash', async () => {
    const drive = createFakeDrive()
    const request = open(drive)
    const old = await createSpreadsheet(request)
    drive.files[0].trashed = true
    expect(await findSpreadsheet(request)).toEqual({ id: old, trashed: true })
    const id = await createSpreadsheet(request)
    expect(id).not.toBe(old)
    expect(await findSpreadsheet(request)).toEqual({ id, trashed: false })
  })

  it('looks on when a page of the search is empty', async () => {
    const pages = [{ files: [], nextPageToken: 'next' }, { files: [{ id: 'diary', trashed: false }] }]
    const addresses: string[] = []
    const request = (async (url: string) => {
      addresses.push(url)
      return pages.shift()
    }) as GoogleRequest
    expect(await findSpreadsheet(request)).toEqual({ id: 'diary', trashed: false })
    expect(addresses[1]).toContain('pageToken=next')
  })

  it('stores dreams in a new spreadsheet', async () => {
    const request = open(createFakeDrive())
    const id = await createSpreadsheet(request)
    await prepareSpreadsheet(request, id)
    await createSheetsStore(request, id).commit([save('dreams', dream('d1'))])
    expect(await createSheetsStore(request, id).dreams.keys()).toEqual(['d1'])
  })
})
