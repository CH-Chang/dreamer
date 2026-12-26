import type { PublicAuthor, ReportView } from '@dreamer/core'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { localTime } from '../../shared/dates'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { personAddress } from '../people/use-person'
import { PagedList } from '../social/PagedList'
import { reasonLabel } from '../social/report-reasons'
import { useReports } from './use-reports'

const typeNames = { user: '使用者', comment: '留言', message: '訊息', match: '匿名聊天' }
const attachmentNames = { image: '圖片', video: '影片', audio: '音訊' }

export function Reports() {
  const { pages, resolution } = useReports()
  const headingRef = useRef<HTMLHeadingElement>(null)

  return (
    <section aria-labelledby="reports-heading" className="grid gap-3">
      <h2 id="reports-heading" ref={headingRef} tabIndex={-1} className="font-serif text-xl">
        檢舉
      </h2>
      <p className="text-sm text-fore-dim">只會附上被檢舉的那一則訊息或留言。匿名聊天的雙方不知道彼此是誰，處理時請不要透露。</p>
      <ErrorText>{resolution.error}</ErrorText>
      <PagedList
        label="檢舉"
        pages={pages}
        empty={<p className="py-3 font-whisper text-fore-dim">沒有待處理的檢舉</p>}
      >
        {(report) => (
          <ReportRow
            key={report.id}
            report={report}
            onResolve={() => {
              if (resolution.busy) return
              headingRef.current?.focus()
              void resolution.run(report)
            }}
          />
        )}
      </PagedList>
    </section>
  )
}

function ReportRow({ report, onResolve }: { report: ReportView; onResolve: () => void }) {
  const { type, reason, note, reporter, reported, message, comment, created_at } = report

  return (
    <li className="grid gap-2 border-b border-line py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-sans font-medium">
          {typeNames[type]}，{reasonLabel(reason)}
        </h3>
        <time dateTime={created_at} className="text-label text-fore-dim">
          {localTime(created_at)}
        </time>
      </div>
      <dl className="flex flex-wrap gap-x-6 text-[0.9375rem]">
        <Person label="被檢舉" person={reported} />
        <Person label="檢舉人" person={reporter} />
      </dl>
      {message && (
        <blockquote className="border-l border-accent/40 pl-4 whitespace-pre-wrap wrap-anywhere">
          {message.text}
          {message.attachment && (
            <p className="text-label text-fore-dim">
              附件：{message.attachment.once ? '只能看一次的照片' : `${attachmentNames[message.attachment.kind]} ${message.attachment.name}`}
            </p>
          )}
        </blockquote>
      )}
      {comment && (
        <>
          <blockquote className="border-l border-accent/40 pl-4 whitespace-pre-wrap wrap-anywhere">{comment.text}</blockquote>
          <DreamLink to={`/dream/${comment.dreamId}`} variant="quiet" size="sm" className="-ml-3.5 justify-self-start">
            前往夢境
          </DreamLink>
        </>
      )}
      {note && <p className="text-[0.9375rem] whitespace-pre-wrap wrap-anywhere">補充說明：{note}</p>}
      <DreamButton
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`處理完成 ${reported ? `@${reported.handle}` : '已離開的使用者'} 的檢舉`}
        onClick={onResolve}
        className="md:justify-self-start"
      >
        處理完成
      </DreamButton>
    </li>
  )
}

const Person = ({ label, person }: { label: string; person: PublicAuthor | null }) => (
  <div className="flex min-w-0 items-center gap-2">
    <dt className="flex-none text-label text-fore-dim">{label}</dt>
    <dd className="min-w-0 wrap-anywhere">
      {person ? (
        <Link
          to={personAddress(person.handle)}
          className="inline-flex min-h-11 min-w-11 items-center underline decoration-line underline-offset-4 hover:text-accent-bright"
        >
          @{person.handle}
        </Link>
      ) : (
        '已離開的使用者'
      )}
    </dd>
  </div>
)
