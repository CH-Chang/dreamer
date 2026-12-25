import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { createGoogleRequest, listTabs, readTabs, sheetTitles } from '@dreamer/storage/google-sheets'
import { createServiceAccount } from '../src/service-account'
import { parseCsv, sheetsToSql, type SheetValues } from './sheets-to-sql'

const usage = `用法：
  tsx scripts/import-sheets.ts --csv <資料夾> --out <檔案.sql>
  tsx scripts/import-sheets.ts --spreadsheet <試算表 ID> --key <服務帳戶.json> --out <檔案.sql>`

function readCsvFolder(folder: string): SheetValues {
  const files = readdirSync(folder)
  return Object.fromEntries(
    sheetTitles.flatMap((title) => {
      const matches = files.filter((file) => file === `${title}.csv` || file.endsWith(` - ${title}.csv`))
      if (matches.length > 1) throw new Error(`工作表 ${title} 有多個 CSV 檔案：${matches.join('、')}`)
      return matches.map((file) => [title, parseCsv(readFileSync(join(folder, file), 'utf8'))])
    }),
  )
}

async function readSpreadsheet(id: string, keyFile: string): Promise<SheetValues> {
  const account = createServiceAccount(readFileSync(keyFile, 'utf8'), fetch, () => new Date())
  const request = createGoogleRequest(account.getAccessToken)
  const tabs = await listTabs(request, id)
  const titles = sheetTitles.filter((title) => tabs.has(title))
  if (!titles.length) throw new Error('試算表內沒有可匯入的工作表')
  const values = await readTabs(request, id, titles)
  return Object.fromEntries(titles.map((title, index) => [title, values[index]]))
}

const { csv, spreadsheet, key, out } = parseArgs({
  options: { csv: { type: 'string' }, spreadsheet: { type: 'string' }, key: { type: 'string' }, out: { type: 'string' } },
}).values

if (!out || Boolean(csv) === Boolean(spreadsheet && key)) {
  console.error(usage)
  process.exit(1)
}

const { sql, counts, warnings } = sheetsToSql(csv ? readCsvFolder(csv) : await readSpreadsheet(spreadsheet!, key!))
writeFileSync(out, sql)
console.table(counts)
for (const warning of warnings) console.warn(warning)
console.log(`已寫入 ${out}，共 ${warnings.length} 則警告`)
