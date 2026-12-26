import type { Page, ReportView } from '@dreamer/core'
import { changeResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'
import { usePages } from '../social/use-pages'

const KEY = 'reports'

const changeReports = (change: (items: ReportView[]) => ReportView[]) =>
  changeResource<Page<ReportView>>(KEY, (page) => ({ ...page, items: change(page.items) }))

export function useReports() {
  const pages = usePages<ReportView>(KEY, (cursor) => gateway().social.reports(cursor))

  const resolution = useAction(async (report: ReportView) => {
    const place = pages.items!.indexOf(report)
    changeReports((items) => items.filter(({ id }) => id !== report.id))
    try {
      await gateway().social.resolveReport(report.id)
    } catch (error) {
      changeReports((items) => [...items.slice(0, place), report, ...items.slice(place)])
      throw error
    }
  })

  return { pages, resolution }
}
