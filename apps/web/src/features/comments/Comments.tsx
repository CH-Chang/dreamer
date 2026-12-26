import type { AuthoredDream, CommentView } from '@dreamer/core'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAction } from '../../shared/use-action'
import { MessageBox } from '../../shared/ui/MessageBox'
import { DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { CommentListSkeleton } from '../../shared/ui/Skeleton'
import { useCapabilities } from '../../stores/connection'
import { rememberReturnTo } from '../auth/return-to'
import { PersonDialog } from '../social/PersonDialog'
import './comments.css'
import { CommentForm } from './CommentForm'
import { CommentItem } from './CommentItem'
import { useComments } from './use-comments'

export function Comments({ dream }: { dream: AuthoredDream }) {
  const { threads, participants, isSignedIn, error, reload, canDelete, create, remove } = useComments(dream)
  const { pathname, search } = useLocation()
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [chosen, setChosen] = useState<CommentView | null>(null)
  const { social } = useCapabilities()
  const [newest, setNewest] = useState<string | null>(null)
  const deletion = useAction(async (id: string) => {
    await remove(id)
    setDeleting(null)
  })

  const pin = async (content: string, parentId: string | null) => {
    const { id } = await create(content, parentId)
    setNewest(id)
  }

  const item = (comment: CommentView) => ({
    comment,
    isNew: comment.id === newest,
    onDelete: canDelete(comment) ? () => setDeleting(comment.id) : undefined,
    onMore: social && isSignedIn && !comment.is_mine ? () => setChosen(comment) : undefined,
  })

  return (
    <div className="grid gap-4">
      {!threads && (error ? <LoadError error={error} onRetry={reload} /> : <CommentListSkeleton />)}
      {threads?.length === 0 && <p className="text-fore-dim">還沒有留言</p>}
      <ul className="notes">
        {threads?.map(({ root, replies }) => (
          <li key={root.id}>
            <CommentItem {...item(root)} onReply={isSignedIn && root.author ? () => setReplyTo(root.id) : undefined} />
            {(replies.length > 0 || replyTo === root.id) && (
              <div className="note-replies">
                {replies.length > 0 && (
                  <ul className="grid gap-2">
                    {replies.map((reply) => (
                      <li key={reply.id}>
                        <CommentItem {...item(reply)} />
                      </li>
                    ))}
                  </ul>
                )}
                {replyTo === root.id && (
                  <CommentForm
                    label="回覆"
                    place={root.id}
                    participants={participants}
                    autoFocus
                    onCancel={() => setReplyTo(null)}
                    onSubmit={async (content) => {
                      await pin(content, root.id)
                      setReplyTo(null)
                    }}
                  />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {isSignedIn ? (
        <CommentForm label="留言" place={dream.id} participants={participants} onSubmit={(content) => pin(content, null)} />
      ) : (
        <DreamLink to="/" variant="quiet" className="-ml-2.5 justify-self-start" onClick={() => rememberReturnTo(pathname + search)}>
          登入後留言
        </DreamLink>
      )}
      <PersonDialog person={chosen?.author ?? null} commentId={chosen?.id} onClose={() => setChosen(null)} />
      <MessageBox
        open={deleting !== null}
        title="刪除留言"
        message="留言和底下的回覆會一起刪除。"
        confirmText="刪除"
        busy={deletion.busy}
        error={deletion.error}
        onConfirm={() => deletion.run(deleting!)}
        onCancel={() => {
          setDeleting(null)
          deletion.clearError()
        }}
      />
    </div>
  )
}
