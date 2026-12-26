import type { PublicAuthor, Relation } from '@dreamer/core'
import { useState } from 'react'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useSession } from '../../stores/session'
import { changeRelation, type RelationAct } from './relations'
import { SignInPrompt } from './SignInPrompt'

interface Props {
  person: PublicAuthor
  relation: Relation | null
  size?: 'sm' | 'md'
}

function labelOf({ blocked, follows, followedBy }: Relation) {
  if (blocked) return '解除封鎖'
  if (follows) return followedBy ? '好友' : '已關注'
  return followedBy ? '回關' : '關注'
}

const stranger: Relation = { follows: false, followedBy: false, blocked: false }

export function RelationButton({ person: { handle, name }, relation, size }: Props) {
  const isSignedIn = useSession((state) => state.user !== null)
  const [asking, setAsking] = useState<'sign-in' | 'unfollow' | null>(null)
  const current = relation ?? stranger
  const { follows, followedBy, blocked } = current
  const { run, busy, error } = useAction((act: RelationAct) => changeRelation(handle, current, act))
  const label = labelOf(current)
  const close = () => setAsking(null)

  const press = () => {
    if (busy) return
    if (!isSignedIn) setAsking('sign-in')
    else if (blocked) void run('unblock')
    else if (follows) setAsking('unfollow')
    else void run('follow')
  }

  return (
    <>
      <DreamButton
        type="button"
        size={size}
        variant={blocked || follows ? 'ghost' : 'primary'}
        aria-label={`${label} ${name}`}
        aria-haspopup={!isSignedIn || follows ? 'dialog' : undefined}
        onClick={press}
        className="min-w-22"
      >
        {label}
      </DreamButton>
      {error && (
        <div className="order-last basis-full">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      <MessageBox
        open={asking === 'unfollow'}
        title={`取消關注 ${name}？`}
        message={followedBy ? '你們就不再是好友。對方不會收到通知。' : '對方不會收到通知。'}
        confirmText="取消關注"
        cancelText="繼續關注"
        onConfirm={() => {
          close()
          void run('unfollow')
        }}
        onCancel={close}
      />
      <SignInPrompt open={asking === 'sign-in'} title={`登入後關注 ${name}`} onClose={close} />
    </>
  )
}
