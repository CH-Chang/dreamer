import type { Match, MatchDetails, Suggestion } from '../domain/entities'
import { aliasOf, EVERYWHERE, MAX_MATCH_AGE, toWishes } from '../domain/matching'
import { quotaPeriods } from '../domain/quotas'
import type { Region } from '../domain/regions'
import { remove, save, stored, swap, type Change, type Store } from '../ports/store'
import type { MatchProfile } from './matching'
import { toMessageView, type Leaving, type MessageView } from './threads'

const DAY = 86_400_000

export const QUIET_DAYS = 7
export const REST_DAYS = 30
export const GONE_PERSON = 'gone:'

const chatStates: Match['state'][] = ['open', 'closed', 'revealed']
const waitingStates: Match['state'][] = ['invited', 'invitation']

export interface SavedMatching {
  profile: MatchProfile | null
  blocked: string[]
  chats: { alias: string; messages: MessageView[] }[]
}

export const daysFrom = (now: Date, days: number) => new Date(now.getTime() + days * DAY)

export const dayOf = (now: Date) => quotaPeriods(now).day.name

export const isChat = ({ state }: Match) => chatStates.includes(state)

// Nobody closes a quiet chat, it simply counts as closed.
export const isOpen = ({ state, last_at }: Match, now: Date) =>
  state === 'open' && last_at >= daysFrom(now, -QUIET_DAYS).toISOString()

// A person who was skipped may come back after some time.
export const isOver = ({ state, last_at }: Match, now: Date) =>
  state === 'skipped' && last_at < daysFrom(now, -REST_DAYS).toISOString()

export const createMatch = (
  id: string,
  user_id: string,
  { code, seed, other_id, likeness, omens, dream_id, other_dream_id }: Suggestion,
  state: Match['state'],
  time: string,
): Match => ({
  id,
  code,
  seed,
  user_id,
  other_id,
  state,
  likeness,
  omens,
  dream_id,
  other_dream_id,
  blocks: false,
  has_written: false,
  exchanges: 0,
  wants_reveal: false,
  other_wants_reveal: false,
  unread: state === 'invitation' ? 1 : 0,
  last_message_id: '',
  last_at: time,
  read_at: '',
  read_up_to: '',
})

export function toProfile(details: MatchDetails, now: Date): MatchProfile {
  const { gender, birth_year, region, fits, regions, min_age, max_age, gender_changed_at, joined_at } = details
  const changeable = gender_changed_at && daysFrom(new Date(gender_changed_at), REST_DAYS).toISOString()
  return {
    gender,
    birthYear: birth_year,
    region,
    ...toWishes(fits),
    wantedRegions: regions.filter((name) => name !== EVERYWHERE) as Region[],
    minAge: min_age,
    maxAge: max_age === MAX_MATCH_AGE ? null : max_age,
    joinedAt: joined_at,
    genderChangeableAt: changeable > now.toISOString() ? changeable : null,
  }
}

export async function seeToday(store: Store, userId: string, now: Date): Promise<void> {
  const details = await store.matchProfiles.get(userId)
  const seen_on = dayOf(now)
  if (details && details.seen_on !== seen_on) await store.replace([swap('matchProfiles', details, { ...details, seen_on })])
}

export async function countNews(store: Store, userId: string, now: Date): Promise<number> {
  const counts = await store.matches.countBy('state', {
    where: { user_id: userId, state: ['invitation', 'open', 'revealed'] },
    range: [
      { field: 'unread', from: 1 },
      { field: 'last_at', from: daysFrom(now, -QUIET_DAYS).toISOString() },
    ],
  })
  return [...counts.values()].reduce((total, count) => total + count, 0)
}

export const readBlockedMatches = (store: Store, userId: string) =>
  store.matches.find({ where: { user_id: userId, blocks: true }, orderBy: { field: 'last_at', direction: 'desc' } })

// Chats stay, and so does what others decided about this person.
export async function leaveMatching(store: Store, userId: string): Promise<Change[]> {
  const [traits, own, others] = await Promise.all([
    store.matchTraits.keys({ where: { user_id: userId } }),
    store.matches.find({ where: { user_id: userId } }),
    store.matches.keys({ where: { other_id: userId, state: waitingStates } }),
  ])
  return [
    ...traits.map((key) => remove('matchTraits', key)),
    ...own.filter((match) => !isChat(match) && !match.blocks).map(({ id }) => remove('matches', id)),
    ...others.map((key) => remove('matches', key)),
    remove('matchLists', userId),
    remove('matchProfiles', userId),
  ]
}

export async function deleteMatching(store: Store, userId: string): Promise<Leaving> {
  const [leaving, own, others, threads] = await Promise.all([
    leaveMatching(store, userId),
    store.matches.find({ where: { user_id: userId } }),
    store.matches.find({ where: { other_id: userId, state: chatStates } }),
    store.conversations.find({ where: { user_id: userId } }),
  ])
  // A revealed chat shares its messages with the conversation, which takes care of them.
  const threadIds = new Set(threads.map(({ thread_id }) => thread_id))
  const codes = own.filter((match) => isChat(match) && !threadIds.has(match.code)).map(({ code }) => code)
  const kept = new Set(others.map(({ code }) => code))
  const [sent, abandoned] = await Promise.all([
    store.messages.find({ where: { user_id: userId, thread_id: codes.filter((code) => kept.has(code)) } }),
    store.messages.keys({ where: { thread_id: codes.filter((code) => !kept.has(code)) } }),
  ])
  return {
    changes: [
      ...leaving,
      ...own.map(({ id }) => remove('matches', id)),
      // Signing up again brings back the same user id, so a block keeps it.
      ...others.map((match) =>
        save('matches', { ...match, state: 'closed', other_id: match.blocks ? userId : `${GONE_PERSON}${match.code}` }),
      ),
      ...sent.map((message) => save('messages', { ...message, user_id: '', client_id: '' })),
      ...abandoned.map((key) => remove('messages', key)),
    ],
    expected: [...stored('matches', [...own, ...others]), ...stored('messages', sent)],
  }
}

export async function exportMatching(store: Store, userId: string, now: Date): Promise<SavedMatching> {
  const [details, matches] = await Promise.all([
    store.matchProfiles.get(userId),
    store.matches.find({ where: { user_id: userId } }),
  ])
  const chats = matches.filter(isChat)
  const messages = await store.messages.find({
    where: { thread_id: chats.map(({ code }) => code) },
    orderBy: { field: 'created_at', direction: 'asc' },
  })
  return {
    profile: details && toProfile(details, now),
    blocked: matches.filter(({ blocks }) => blocks).map(({ seed }) => aliasOf(seed)),
    chats: chats.map(({ code, seed }) => ({
      alias: aliasOf(seed),
      messages: messages.filter(({ thread_id }) => thread_id === code).map((message) => toMessageView(message, userId, now)),
    })),
  }
}
