interface CellData {
  userEnteredValue?: { stringValue: string }
}

interface FakeTab {
  title: string
  columnCount: number
  rows: string[][]
}

const read = ({ userEnteredValue }: CellData) => userEnteredValue?.stringValue ?? ''

const trimEnd = <T>(items: T[], isEmpty: (item: T) => boolean) =>
  items.slice(0, items.findLastIndex((item) => !isEmpty(item)) + 1)

export function createFakeGoogle(initial: Record<string, string[][]> = {}, columnCount = 26) {
  let tabs = new Map<number, FakeTab>(
    Object.entries(initial).map(([title, rows], index) => [index * 7, { title, columnCount, rows: structuredClone(rows) }]),
  )
  const state = { requests: 0, failWrites: false, failures: [] as Response[], updates: [] as Record<string, any>[] }

  const setCells = (tab: FakeTab, rowIndex: number, columnIndex: number, cells: CellData[]) => {
    if (columnIndex + cells.length > tab.columnCount) throw new Error('Cells are outside the grid')
    while (tab.rows.length <= rowIndex) tab.rows.push([])
    const row = tab.rows[rowIndex]
    while (row.length < columnIndex) row.push('')
    cells.forEach((cell, index) => (row[columnIndex + index] = read(cell)))
  }

  const apply = (request: Record<string, any>) => {
    if (request.addSheet) {
      const { sheetId, title, gridProperties } = request.addSheet.properties
      if (tabs.has(sheetId)) throw new Error('Sheet id is taken')
      tabs.set(sheetId, { title, columnCount: gridProperties.columnCount, rows: [] })
    } else if (request.appendDimension) {
      tabs.get(request.appendDimension.sheetId)!.columnCount += request.appendDimension.length
    } else if (request.appendCells) {
      const tab = tabs.get(request.appendCells.sheetId)!
      tab.rows = trimEnd(tab.rows, (row) => !row.some(Boolean))
      for (const { values } of request.appendCells.rows) setCells(tab, tab.rows.length, 0, values)
    } else if (request.updateCells.range) {
      const { sheetId, startRowIndex } = request.updateCells.range
      const row = tabs.get(sheetId)!.rows[startRowIndex]
      row.fill('')
    } else {
      const { start, rows } = request.updateCells
      setCells(tabs.get(start.sheetId)!, start.rowIndex, start.columnIndex, rows[0].values)
    }
  }

  const fetcher = (async (input: string, init: RequestInit) => {
    state.requests += 1
    const failure = state.failures.shift()
    if (failure) return failure
    const url = new URL(input)
    if (url.pathname.endsWith(':batchUpdate')) {
      if (state.failWrites) return new Response(null, { status: 503 })
      const { requests } = JSON.parse(init.body as string)
      const previous = structuredClone(tabs)
      try {
        requests.forEach(apply)
      } catch {
        tabs = previous
        return new Response(null, { status: 400 })
      }
      state.updates.push(...requests)
      return Response.json({})
    }
    if (url.pathname.endsWith('/values:batchGet')) {
      const ranges = url.searchParams.getAll('ranges').map((range) => rowsOf(range.slice(1, -1)))
      if (ranges.includes(undefined)) return new Response(null, { status: 400 })
      const valueRanges = ranges.map((rows) => ({
        values: trimEnd(rows!.map((row) => trimEnd(row, (cell) => !cell)), (row) => !row.length),
      }))
      return Response.json({ valueRanges })
    }
    return Response.json({
      sheets: [...tabs].map(([sheetId, { title, columnCount }]) => ({
        properties: { sheetId, title, gridProperties: { columnCount } },
      })),
    })
  }) as unknown as typeof fetch

  const rowsOf = (title: string) => [...tabs.values()].find((tab) => tab.title === title)?.rows

  return { fetcher, state, rowsOf: (title: string) => rowsOf(title)! }
}
