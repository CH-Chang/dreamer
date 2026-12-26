import type { PublicAuthor } from '@dreamer/core'
import { useState } from 'react'
import { Dialog } from '../../shared/ui/motion'
import { BlockForm } from './BlockDialog'
import { reportTo } from './relations'
import { ReportForm } from './ReportDialog'

interface Props {
  person: PublicAuthor | null
  // The report is then about this comment.
  commentId?: string
  onClose: () => void
}

type Step = 'menu' | 'block' | 'report'

const choice = 'menu-item w-full hover:bg-ground-700 hover:text-accent-bright'

export function PersonDialog({ person, commentId, onClose }: Props) {
  const [step, setStep] = useState<Step>('menu')
  const close = () => {
    setStep('menu')
    onClose()
  }

  const name = person?.name
  const titles: Record<Step, string | undefined> = {
    menu: name,
    block: `封鎖 ${name}`,
    report: commentId ? `檢舉 ${name} 的留言` : `檢舉 ${name}`,
  }

  return (
    <Dialog open={person !== null} onClose={close} title={titles[step]} className="sm:max-w-sm">
      {step === 'menu' && (
        <ul className="-mx-3">
          <li>
            <button type="button" className={choice} onClick={() => setStep('block')} data-autofocus>
              封鎖
            </button>
          </li>
          <li>
            <button type="button" className={choice} onClick={() => setStep('report')}>
              {commentId ? '檢舉留言' : '檢舉'}
            </button>
          </li>
        </ul>
      )}
      {person && step === 'block' && <BlockForm handle={person.handle} onClose={close} />}
      {person && step === 'report' && (
        <ReportForm
          onSend={commentId ? reportTo('comment', commentId) : reportTo('user', person.handle)}
          onClose={close}
        />
      )}
    </Dialog>
  )
}
