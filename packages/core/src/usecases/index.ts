import { createAccountUsecases } from './account'
import { createArtworkUsecases } from './artworks'
import { createCategoryUsecases } from './categories'
import { createCommentUsecases } from './comments'
import type { Dependencies, Viewer } from './context'
import { createDreamUsecases } from './dreams'
import { createMatchingUsecases } from './matching'
import { createMessageUsecases } from './messages'
import { createModelUsecases } from './models'
import { createRateLimitUsecases } from './rate-limits'
import { createSocialUsecases } from './social'
import { createUserUsecases } from './users'

export const createUsecases = (dependencies: Dependencies) => ({
  users: { ...createUserUsecases(dependencies), ...createAccountUsecases(dependencies) },
  dreams: createDreamUsecases(dependencies),
  categories: createCategoryUsecases(dependencies),
  artworks: createArtworkUsecases(dependencies),
  comments: createCommentUsecases(dependencies),
  rateLimits: createRateLimitUsecases(dependencies),
  models: createModelUsecases(dependencies),
  social: createSocialUsecases(dependencies),
  messages: createMessageUsecases(dependencies),
  matching: createMatchingUsecases(dependencies),
})

export type Usecases = ReturnType<typeof createUsecases>

type ServerOnly =
  | 'signIn'
  | 'linkIdentity'
  | 'unlinkIdentity'
  | 'claim'
  | 'takeText'
  | 'setSystemOperation'
  | 'getOperation'
  | 'canView'
  | 'accessTo'
  | 'markLost'

type Bound<T> = {
  [M in Exclude<keyof T, ServerOnly>]: T[M] extends (viewer: Viewer, ...args: infer A) => infer R
    ? (...args: A) => R
    : never
}

export type Gateway = { [G in keyof Usecases]: Bound<Usecases[G]> }

export function createGateway(call: (group: string, method: string, args: unknown[]) => Promise<unknown>): Gateway {
  const group = (name: string) =>
    new Proxy({}, { get: (_, method) => (...args: unknown[]) => call(name, String(method), args) })
  return {
    users: group('users'),
    dreams: group('dreams'),
    categories: group('categories'),
    artworks: group('artworks'),
    comments: group('comments'),
    rateLimits: group('rateLimits'),
    models: group('models'),
    social: group('social'),
    messages: group('messages'),
    matching: group('matching'),
  } as Gateway
}

export const createLocalGateway = (usecases: Usecases, viewer: Viewer): Gateway =>
  createGateway(async (group, method, args) => {
    const methods = usecases[group as keyof Usecases] as unknown as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >
    return methods[method](viewer, ...args)
  })

export type { AccountData, SavedConversation } from './account'
export type { ArtworkInput, ArtworkView } from './artworks'
export type { CategoryInput, CategoryPatch, CategoryView } from './categories'
export type { CommentInput, CommentView } from './comments'
export type { Dependencies, PublicAuthor, Signal, Viewer } from './context'
export type { AuthoredDream, DreamInput, DreamPatch, DreamView, FeedItem, FeedOptions, FeedPage } from './dreams'
export type { SavedMatching } from './matches'
export type {
  MatchChat,
  MatchDay,
  MatchDream,
  MatchMessageInput,
  MatchProfile,
  MatchProfileInput,
  MatchReportInput,
  Stranger,
} from './matching'
export type { ConversationView, MessageBox, MessageInput, SpentPhoto, UnreadCounts } from './messages'
export type { ModelChoices } from './models'
export type { SiteUsage, Usage } from './quotas'
export type { ArtworkLimit, RateLimitInput, SiteLimitInput } from './rate-limits'
export type { Page } from './paging'
export type { PersonView, Relation } from './people'
export { createSecurity, needsConfirmation } from './security'
export type { NewPasskey, Proof, SavedSecurity, SecurityChange, SecurityUsecases } from './security'
export type { ReportInput, ReportView } from './social'
export type { AttachmentView, MessageView } from './threads'
export type { Author, IdentityView, SignInInput, UserPatch } from './users'
