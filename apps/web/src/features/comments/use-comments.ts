import type { AuthoredDream, CommentView, PublicAuthor } from '@dreamer/core'
import { isDomainError } from '../../shared/errors'
import { changeResource, useResource } from '../../shared/resource'
import { gateway, useSession } from '../../stores/session'
import { addToCommentCount } from '../public-dreams/public-dreams'

export interface Thread {
  root: CommentView
  replies: CommentView[]
}

function toThreads(comments: CommentView[]): Thread[] {
  const threads = new Map<string, Thread>()
  for (const root of comments) if (!root.parent_id) threads.set(root.id, { root, replies: [] })
  for (const reply of comments) if (reply.parent_id) threads.get(reply.parent_id)?.replies.push(reply)
  return [...threads.values()]
}

function participantsOf(dream: AuthoredDream, comments: CommentView[]): PublicAuthor[] {
  const authors = [dream.author, ...comments.map(({ author }) => author)].filter((author) => author !== null)
  return [...new Map(authors.map((author) => [author.handle, author])).values()]
}

export function useComments(dream: AuthoredDream) {
  const isSignedIn = useSession((state) => state.user !== null)
  const key = `comments/${dream.id}`
  const { data, ...resource } = useResource(key, () => gateway().comments.list(dream.id))
  const comments = isDomainError(resource.error, 'not-found') ? undefined : data

  return {
    ...resource,
    threads: comments && toThreads(comments),
    participants: participantsOf(dream, comments ?? []),
    isSignedIn,
    canDelete: (comment: CommentView) => comment.is_mine || dream.is_mine,

    async create(content: string, parent_id: string | null) {
      const comment = await gateway().comments.create({ target_type: 'dream', target_id: dream.id, content, parent_id })
      changeResource<CommentView[]>(key, (current) => [...current, comment])
      addToCommentCount(dream.id, 1)
      return comment
    },

    async remove(id: string) {
      await gateway().comments.delete(id)
      const isRemoved = (comment: CommentView) => comment.id === id || comment.parent_id === id
      const removed = comments?.filter((comment) => comment.author && isRemoved(comment)) ?? []
      changeResource<CommentView[]>(key, (current) => current.filter((comment) => !isRemoved(comment)))
      addToCommentCount(dream.id, -removed.length)
    },
  }
}
