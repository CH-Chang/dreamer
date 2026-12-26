import type { Author, Page, PersonView, Relation, ReportInput, ReportReason } from '@dreamer/core'
import { changeResource, changeResources, refreshResources } from '../../shared/resource'
import { refreshConversation } from '../../stores/messages'
import { gateway, useSession } from '../../stores/session'
import { FOLLOWING, forgetAuthor, resetAllPublicDreams, resetPublicDreams } from '../public-dreams/public-dreams'

const expected = {
  follow: (relation: Relation): Relation => ({ ...relation, follows: true }),
  unfollow: (relation: Relation): Relation => ({ ...relation, follows: false }),
  unblock: (relation: Relation): Relation => ({ ...relation, blocked: false }),
}

export const reportTo = (type: ReportInput['type'], target: string) => (reason: ReportReason, note: string) =>
  gateway().social.report({ type, target, reason, note })

export type RelationAct = keyof typeof expected

function show(handle: string, { follows, followedBy, blocked }: Relation) {
  const relation = { follows, followedBy, blocked }
  changeResource<Author | null>(`author/${handle}`, (author) =>
    author?.relation
      ? {
          ...author,
          relation,
          followers: author.followers + Number(follows) - Number(author.relation.follows),
          following: author.following + Number(followedBy) - Number(author.relation.followedBy),
        }
      : author,
  )
  changeResources<Page<PersonView>>('social/', (page) => ({
    ...page,
    items: page.items.map((person) => (person.handle === handle ? { ...person, ...relation } : person)),
  }))
}

function settle(handle: string) {
  refreshResources(`author/${useSession.getState().user?.handle}`)
  resetPublicDreams(FOLLOWING)
  refreshConversation(handle)
}

export async function changeRelation(handle: string, current: Relation, act: RelationAct) {
  show(handle, expected[act](current))
  try {
    show(handle, await gateway().social[act](handle))
  } catch (error) {
    show(handle, current)
    throw error
  }
  settle(handle)
  if (act !== 'unblock') return
  resetAllPublicDreams()
  refreshResources(`author/${handle}`)
}

export async function blockPerson(handle: string) {
  show(handle, await gateway().social.block(handle))
  settle(handle)
  forgetAuthor(handle)
  refreshResources('comments/', 'dream/')
}
