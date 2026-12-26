import type { Gender, Match, MatchDetails, MatchTraits, Message, Report, ReportReason, Suggestion } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { findFinalists, rank, toLikeness, type Likeness } from '../domain/likeness'
import {
  ageIn,
  aliasOf,
  DAILY_INVITATIONS,
  DAILY_SUGGESTIONS,
  EVERYWHERE,
  MATCH_STAGES,
  MAX_MATCH_AGE,
  MAX_OPEN_MATCHES,
  MIN_MATCH_AGE,
  MIN_MATCH_DREAMS,
  stageOf,
  toAgeBand,
  toAnonymousText,
  toCounterparts,
  toFits,
  toWishes,
} from '../domain/matching'
import { countOmens, topOmens, type OmenKey } from '../domain/omens'
import { quotaPeriods } from '../domain/quotas'
import type { Region } from '../domain/regions'
import {
  isGender,
  isRegion,
  isReportReason,
  MAX_MESSAGE_LENGTH,
  MAX_REPORT_NOTE_LENGTH,
  requireChoices,
  requireString,
  requireText,
  requireValid,
} from '../domain/validation'
import { save, swap } from '../ports/store'
import { notFound, readTie, requireUser, requireViewer, type Dependencies, type Viewer } from './context'
import { createMatchTraits } from './match-traits'
import {
  createMatch,
  dayOf,
  daysFrom,
  GONE_PERSON,
  isChat,
  isOpen,
  isOver,
  leaveMatching,
  QUIET_DAYS,
  REST_DAYS,
  seeToday,
  toProfile,
} from './matches'
import { findPage, type Page } from './paging'
import { readPeople, readSides } from './people'
import { revealChanges } from './reveal'
import { put, settle, tryWrite } from './settle'
import { justAfter, toMessageView, type MessageView } from './threads'

export interface MatchProfileInput {
  gender: Gender
  birthYear: number
  region: Region
  // Null is off, an empty list is everyone.
  friends: Gender[] | null
  romance: Gender[] | null
  // Empty is everywhere.
  wantedRegions: Region[]
  minAge: number
  maxAge: number | null
}

export interface MatchProfile extends MatchProfileInput {
  joinedAt: string
  genderChangeableAt: string | null
}

export interface Stranger {
  code: string
  alias: string
  seed: string
  // Empty, like the region, once the person left matching.
  ageBand: string
  region: Region | null
  gender: Gender | null
  likeness: Likeness
  omens: OmenKey[]
}

export interface MatchDay {
  suggestions: (Stranger & { state: 'new' | 'invited' })[]
  invitations: Stranger[]
  missingDreams: number
  nextAt: string
}

export interface MatchDream {
  title: string
  description: string
  date: string
}

export interface MatchChat {
  code: string
  stranger: Stranger
  stage: 1 | 2 | 3 | 4
  exchanges: number
  nextStageAt: number | null
  dreams: { mine: MatchDream; theirs: MatchDream } | null
  traits: { mine: OmenKey[]; theirs: OmenKey[]; bio: string } | null
  wantsReveal: boolean
  otherWantsReveal: boolean
  // Set once both want to be known.
  handle: string | null
  state: 'open' | 'closed'
  // Set on the last day before a quiet chat closes.
  closesAt: string | null
  last: MessageView | null
  unread: number
  readUpTo: string | null
  updated_at: string
}

export interface MatchMessageInput {
  code: string
  clientId: string
  text: string
}

export interface MatchReportInput {
  code: string
  messageId: string | null
  reason: ReportReason
  note: string
}

const PAGE_SIZE = 20
const MESSAGE_PAGE_SIZE = 30
const MAX_CANDIDATES = 500
const MAX_INVITATIONS = 50
const MAX_SHARED_OMENS = 4
const MAX_FREQUENT_OMENS = 3
const JOINS_PER_MONTH = 2

const closed = () => new DomainError('conflict', '這段聊天已經結束', 'closed')
const full = (whose: string) => new DomainError('conflict', `${whose}同時進行的聊天已滿 ${MAX_OPEN_MATCHES} 個`, 'full')
const strangerGone = () => notFound('夢友')

const mirror = ({ code, likeness, omens, dream_id, other_dream_id }: Suggestion, other_id: string, seed: string): Suggestion => ({
  code,
  seed,
  other_id,
  likeness,
  omens,
  dream_id: other_dream_id,
  other_dream_id: dream_id,
})

export function createMatchingUsecases(dependencies: Dependencies) {
  const { store, counters, createId, now, notify } = dependencies
  const { refresh } = createMatchTraits(dependencies)

  const thisYear = () => Number(dayOf(now()).slice(0, 4))

  const quietSince = () => daysFrom(now(), -QUIET_DAYS).toISOString()

  const tell = (userId: string, code: string) => notify?.(userId, { type: 'match', code })

  const readDetails = (input: MatchProfileInput) => {
    const year = thisYear()
    const birth_year = input.birthYear
    if (!Number.isInteger(birth_year) || birth_year > year || ageIn(year, birth_year) > MAX_MATCH_AGE) {
      throw new DomainError('invalid', '出生年不正確')
    }
    if (ageIn(year, birth_year) < MIN_MATCH_AGE) {
      throw new DomainError('invalid', '夢友只開放給滿 18 歲的人，只看出生年時要到滿 19 歲那年才能確定', 'too_young')
    }
    const gender = requireValid(input.gender, isGender, '性別')
    const friends = input.friends && requireChoices(input.friends, isGender, '想認識的性別')
    const romance = input.romance && requireChoices(input.romance, isGender, '想認識的性別')
    if (!friends && !romance) throw new DomainError('invalid', '交朋友和發展感情至少要選一個')
    if ([friends, romance].some((genders) => genders?.includes('private'))) {
      throw new DomainError('invalid', '想認識不透露性別的人，請選擇所有人')
    }
    const min_age = input.minAge
    const max_age = input.maxAge ?? MAX_MATCH_AGE
    const isAge = (age: number) => Number.isInteger(age) && age >= MIN_MATCH_AGE && age <= MAX_MATCH_AGE
    if (!isAge(min_age) || !isAge(max_age) || min_age > max_age) throw new DomainError('invalid', '年齡範圍不正確')
    const regions: string[] = requireChoices(input.wantedRegions, isRegion, '想認識的地區')
    return {
      gender,
      birth_year,
      region: requireValid(input.region, isRegion, '地區'),
      fits: toFits(gender, { friends, romance }),
      regions: regions.length ? regions : [EVERYWHERE],
      min_age,
      max_age,
    }
  }

  const toStranger = ({ code, seed, likeness, omens }: Suggestion, other?: MatchDetails): Stranger => ({
    code,
    alias: aliasOf(seed),
    seed,
    ageBand: other ? toAgeBand(ageIn(thisYear(), other.birth_year)) : '',
    region: other?.region ?? null,
    gender: !other || other.gender === 'private' ? null : other.gender,
    likeness,
    omens: omens.slice(0, MAX_SHARED_OMENS),
  })

  const readAllDetails = async (ids: string[]) =>
    new Map((await store.matchProfiles.find({ where: { id: ids } })).map((details) => [details.id, details]))

  const findExcluded = async (user_id: string): Promise<string[]> => {
    const [ties, sides, own, others, sent, received] = await Promise.all([
      store.ties.find({ where: { user_id } }),
      store.conversations.find({ where: { user_id } }),
      store.matches.find({ where: { user_id } }),
      store.matches.find({ where: { other_id: user_id } }),
      store.reports.find({ where: { user_id } }),
      store.reports.find({ where: { reported_id: user_id } }),
    ])
    const isKnown = (match: Match) => !isOver(match, now())
    return [
      user_id,
      ...ties.filter((tie) => tie.follows || tie.followed_by || tie.is_hidden).map(({ other_id }) => other_id),
      ...[...sides, ...own.filter(isKnown)].map(({ other_id }) => other_id),
      ...[...others.filter(isKnown), ...received].map((row) => row.user_id),
      ...sent.map(({ reported_id }) => reported_id),
    ]
  }

  const suggest = async (me: MatchDetails): Promise<Suggestion[]> => {
    const year = thisYear()
    const age = ageIn(year, me.birth_year)
    const people = await store.matchProfiles.find({
      where: { region: me.regions.includes(EVERYWHERE) ? undefined : (me.regions as Region[]) },
      range: [
        { field: 'seen_on', from: dayOf(daysFrom(now(), -REST_DAYS)) },
        { field: 'starts_on', to: dayOf(now()) },
        { field: 'dreams', from: MIN_MATCH_DREAMS },
        { field: 'birth_year', from: ageIn(year, me.max_age), to: ageIn(year, me.min_age) },
        { field: 'min_age', to: age },
        { field: 'max_age', from: age },
      ],
      overlaps: { fits: toCounterparts(me.gender, toWishes(me.fits)), regions: [EVERYWHERE, me.region] },
      without: { field: 'id', values: await findExcluded(me.id) },
      orderBy: { field: 'seen_on', direction: 'desc' },
      limit: MAX_CANDIDATES,
    })
    if (!people.length) return []
    const { finalists, weights } = findFinalists(me, people)
    const dreams = new Map([me, ...finalists].map(({ id }): [string, MatchTraits[]] => [id, []]))
    for (const traits of await store.matchTraits.find({ where: { user_id: [...dreams.keys()] } })) {
      dreams.get(traits.user_id)!.push(traits)
    }
    const compared = finalists.map((item) => ({ item, dreams: dreams.get(item.id)! }))
    return rank(me, dreams.get(me.id)!, compared, weights)
      .slice(0, DAILY_SUGGESTIONS)
      .map(({ item, score, omens, mine, theirs }) => ({
        code: createId(),
        seed: createId(),
        other_id: item.id,
        likeness: toLikeness(score),
        omens,
        dream_id: mine,
        other_dream_id: theirs,
      }))
  }

  // A day without anyone is looked at again, for whoever joins later.
  const readList = (me: string) =>
    settle(async () => {
      const [details, list] = await Promise.all([store.matchProfiles.get(me), store.matchLists.get(me)])
      if (!details || !list) throw new DomainError('conflict', '請先加入夢友', 'not_joined')
      const day = dayOf(now())
      if (list.day === day) return { details, items: list.items }
      const isReady = details.starts_on <= day && details.dreams >= MIN_MATCH_DREAMS
      const items = isReady ? await suggest(details) : []
      if (!items.length) return { details, items }
      return (await store.replace([swap('matchLists', list, { id: me, day, items })])) ? { details, items } : undefined
    })

  const findSuggestion = async (me: string, code: string): Promise<Suggestion | undefined> => {
    const list = await store.matchLists.get(me)
    return list?.day === dayOf(now()) ? list.items.find((item) => item.code === code) : undefined
  }

  const findMatch = async (user_id: string, code: string): Promise<Match | undefined> =>
    (await store.matches.find({ where: { code, user_id }, limit: 1 }))[0]

  const requireChat = async (me: string, code: string): Promise<Match> => {
    const mine = await findMatch(me, code)
    if (!mine || !isChat(mine)) throw notFound('聊天')
    return mine
  }

  const requireOpen = async (me: string, code: string): Promise<{ mine: Match; theirs: Match }> => {
    const mine = await requireChat(me, code)
    const theirs = isOpen(mine, now()) ? await findMatch(mine.other_id, code) : undefined
    if (!theirs) throw closed()
    return { mine, theirs }
  }

  // Only what the stage of each chat allows is read and sent.
  const viewAll = async (me: string, matches: Match[]): Promise<MatchChat[]> => {
    const time = now()
    const isLive = (match: Match) => match.state === 'revealed' || isOpen(match, time)
    const reached = (stage: number) => matches.filter((match) => isLive(match) && stageOf(match.exchanges) >= stage)
    const others = (rows: Match[]) => rows.map(({ other_id }) => other_id)
    const second = reached(2)
    const third = reached(3)
    const [details, users, people, dreams, traits, messages] = await Promise.all([
      readAllDetails([me, ...others(matches)]),
      store.users.find({ where: { id: second.length ? [me, ...others(second)] : [] } }),
      readPeople(store, me, others(matches.filter(({ state }) => state === 'revealed'))),
      store.dreams.find({
        where: { id: second.flatMap(({ dream_id, other_dream_id }) => [dream_id, other_dream_id]), visibility: 'public' },
      }),
      store.matchTraits.find({ where: { user_id: third.length ? [me, ...others(third)] : [] } }),
      store.messages.find({ where: { id: matches.map(({ last_message_id }) => last_message_id).filter(Boolean) } }),
    ])
    const userOf = new Map(users.map((user) => [user.id, user]))
    const dreamOf = new Map(dreams.map((dream) => [dream.id, dream]))
    const lastOf = new Map(messages.map((message) => [message.id, toMessageView(message, me, now())]))

    const hideNames = (userId: string, text: string) => {
      const { handle = '', name = '' } = userOf.get(userId) ?? {}
      return toAnonymousText(text, [handle, name])
    }
    const viewDream = (userId: string, id: string): MatchDream | null => {
      const dream = dreamOf.get(id)
      if (dream?.user_id !== userId || !details.has(userId)) return null
      return { title: hideNames(userId, dream.title), description: hideNames(userId, dream.description), date: dream.date }
    }
    const frequentOmens = (userId: string) =>
      topOmens(countOmens(traits.filter(({ user_id }) => user_id === userId).map(({ omens }) => omens)), MAX_FREQUENT_OMENS)

    return matches.map((match) => {
      const { code, other_id, exchanges } = match
      const isShown = isLive(match)
      const isRevealed = match.state === 'revealed'
      const stage = stageOf(exchanges)
      const mine = isShown && stage >= 2 ? viewDream(me, match.dream_id) : null
      const theirs = mine && viewDream(other_id, match.other_dream_id)
      const person = people.get(other_id)
      const closesAt = daysFrom(new Date(match.last_at), QUIET_DAYS)
      const isClosing = isShown && !isRevealed && daysFrom(time, 1) >= closesAt
      return {
        code,
        stranger: toStranger(match, details.get(other_id)),
        stage,
        exchanges,
        nextStageAt: MATCH_STAGES.find((needed) => exchanges < needed) ?? null,
        dreams: mine && theirs && { mine, theirs },
        traits:
          isShown && stage >= 3
            ? {
                mine: frequentOmens(me),
                theirs: frequentOmens(other_id),
                bio: details.has(other_id) ? hideNames(other_id, userOf.get(other_id)?.bio ?? '') : '',
              }
            : null,
        wantsReveal: match.wants_reveal,
        otherWantsReveal: match.other_wants_reveal,
        handle: isRevealed && person && !person.isHidden ? person.person.handle : null,
        state: isShown && !isRevealed ? 'open' : 'closed',
        closesAt: isClosing ? closesAt.toISOString() : null,
        last: lastOf.get(match.last_message_id) ?? null,
        unread: isShown ? match.unread : 0,
        readUpTo: match.read_up_to || null,
        updated_at: match.last_at,
      }
    })
  }

  const view = async (me: string, match: Match) => (await viewAll(me, [match]))[0]

  const requireRoom = async (me: string, other: string) => {
    const countOpen = (user_id: string) =>
      store.matches.count({ where: { user_id, state: 'open' }, range: { field: 'last_at', from: quietSince() } })
    const [own, theirs] = await Promise.all([countOpen(me), countOpen(other)])
    if (own >= MAX_OPEN_MATCHES) throw full('你')
    if (theirs >= MAX_OPEN_MATCHES) throw full('對方')
  }

  const openChat = async (suggestion: Suggestion, mine: Match | undefined, theirs: Match): Promise<Match | undefined> => {
    const { user_id, other_id: me, code } = theirs
    await requireRoom(me, user_id)
    const time = now().toISOString()
    const own = createMatch(mine?.id ?? createId(), me, suggestion, 'open', time)
    const isWritten = await tryWrite(store, [
      swap('matches', theirs, { ...theirs, state: 'open', unread: 0, last_at: time }),
      put('matches', mine, own),
    ])
    if (isWritten) tell(user_id, code)
    return isWritten ? own : undefined
  }

  const acceptOnce = async (mine: Match): Promise<Match | undefined> => {
    if (isChat(mine)) return mine
    const theirs = mine.state === 'invitation' ? await findMatch(mine.other_id, mine.code) : undefined
    if (theirs?.state !== 'invited') throw notFound('邀請')
    return openChat(mine, mine, theirs)
  }

  const takeInvitation = async (me: string) => {
    const { day } = quotaPeriods(now())
    const id = `match-invite:${me}:${day.name}`
    if (!(await counters.take({ id, limit: DAILY_INVITATIONS, expiresAt: day.endsAt }))) {
      throw new DomainError('quota', `今天已經邀請 ${DAILY_INVITATIONS} 個人了，明天再來`)
    }
    return () => counters.giveBack(id)
  }

  // Answers null while the other has not answered, whatever the reason.
  const inviteOnce = async (me: string, code: string): Promise<Match | null | undefined> => {
    const suggestion = await findSuggestion(me, code)
    if (!suggestion) throw strangerGone()
    const { other_id } = suggestion
    const [{ mine, theirs }, other, tie] = await Promise.all([
      readSides(store.matches, me, other_id),
      store.matchProfiles.get(other_id),
      readTie(store, me, other_id),
    ])
    if (!other) throw strangerGone()
    if (mine?.state === 'invited') return null
    if (mine?.state === 'invitation') return acceptOnce(mine)
    if (mine && !isOver(mine, now())) throw strangerGone()

    const time = now().toISOString()
    if (theirs?.state === 'invited' && !tie?.is_hidden) {
      return openChat(mirror(theirs, other_id, suggestion.seed), mine, theirs)
    }
    const isDelivered = !tie?.is_hidden && (!theirs || isOver(theirs, now()))
    const received = createMatch(theirs?.id ?? createId(), other_id, mirror(suggestion, me, createId()), 'invitation', time)
    const isWritten = await tryWrite(store, [
      put('matches', mine, createMatch(mine?.id ?? createId(), me, suggestion, 'invited', time)),
      ...(isDelivered ? [put('matches', theirs, received)] : []),
    ])
    if (!isWritten) return undefined
    if (isDelivered) tell(other_id, code)
    return null
  }

  const dismiss = (me: string, code: string, state: 'skipped' | 'declined'): Promise<true> =>
    settle(async () => {
      const mine = await findMatch(me, code)
      const last_at = now().toISOString()
      if (mine) {
        if (mine.state !== 'invitation') return true
        return (await store.replace([swap('matches', mine, { ...mine, state, unread: 0, last_at })])) || undefined
      }
      const suggestion = state === 'skipped' ? await findSuggestion(me, code) : undefined
      if (!suggestion) throw strangerGone()
      const { mine: known } = await readSides(store.matches, me, suggestion.other_id)
      if (known && !isOver(known, now())) return true
      const skipped = createMatch(known?.id ?? createId(), me, suggestion, state, last_at)
      return (await tryWrite(store, [put('matches', known, skipped)])) || undefined
    })

  // Ends the chat for both, and the other learns nothing but that.
  const end = async (me: string, code: string, isBlock: boolean): Promise<void> => {
    const receiver = await settle(async () => {
      const mine = await findMatch(me, code)
      if (!mine || (!isBlock && !isChat(mine))) throw notFound('聊天')
      if (mine.state === 'revealed') {
        if (isBlock) throw new DomainError('conflict', '你們已經認出彼此，請從對方的個人頁封鎖')
        return ''
      }
      const theirs = isChat(mine) ? await findMatch(mine.other_id, code) : undefined
      const state = isChat(mine) ? 'closed' : 'declined'
      const isWritten = await store.replace([
        swap('matches', mine, { ...mine, state, unread: 0, blocks: isBlock || mine.blocks }),
        ...(theirs ? [swap('matches', theirs, { ...theirs, state: 'closed', unread: 0 })] : []),
      ])
      return isWritten ? (theirs && mine.state === 'open' ? theirs.user_id : '') : undefined
    })
    if (receiver) tell(receiver, code)
  }

  return {
    async profile(viewer: Viewer): Promise<MatchProfile | null> {
      const details = await store.matchProfiles.get(requireViewer(viewer))
      return details && toProfile(details, now())
    },

    async join(viewer: Viewer, input: MatchProfileInput): Promise<MatchProfile> {
      const { id } = await requireUser(store, viewer)
      const wanted = readDetails(input)
      const time = now()
      const joined_at = time.toISOString()
      const today = dayOf(time)
      const tomorrow = dayOf(daysFrom(time, 1))
      const details = await settle(async () => {
        const before = await store.matchProfiles.get(id)
        if (before) {
          const after: MatchDetails = { ...before, ...wanted }
          if (JSON.stringify(after) === JSON.stringify(before)) return before
          after.starts_on = tomorrow
          if (after.gender !== before.gender) {
            if (toProfile(before, time).genderChangeableAt) {
              throw new DomainError('conflict', `性別每 ${REST_DAYS} 天只能更改一次`, 'gender_locked')
            }
            after.gender_changed_at = joined_at
          }
          return (await store.replace([swap('matchProfiles', before, after)])) ? after : undefined
        }
        // Leaving forgets the gender, so joining again counts as a change of it.
        const slot = `match-join:${id}`
        const isBack = Boolean((await counters.read(slot)).get(slot))
        const expiresAt = daysFrom(time, REST_DAYS).getTime()
        if (!(await counters.take({ id: slot, limit: JOINS_PER_MONTH, expiresAt }))) {
          throw new DomainError('quota', `${REST_DAYS} 天內只能加入 ${JOINS_PER_MONTH} 次，請過些日子再來`)
        }
        const after: MatchDetails = {
          id,
          ...wanted,
          dreams: 0,
          omens: [],
          signs: '',
          starts_on: isBack ? tomorrow : today,
          seen_on: today,
          gender_changed_at: isBack ? joined_at : '',
          joined_at,
        }
        await store.commit([save('matchProfiles', after), save('matchLists', { id, day: '', items: [] })])
        return after
      })
      await refresh(id)
      return toProfile(details, time)
    },

    async leave(viewer: Viewer): Promise<void> {
      await store.commit(await leaveMatching(store, requireViewer(viewer)))
    },

    async today(viewer: Viewer): Promise<MatchDay> {
      const me = requireViewer(viewer)
      await seeToday(store, me, now())
      await refresh(me)
      const { details, items } = await readList(me)
      const [matches, waiting] = await Promise.all([
        store.matches.find({ where: { user_id: me, other_id: items.map(({ other_id }) => other_id) } }),
        store.matches.find({
          where: { user_id: me, state: 'invitation' },
          orderBy: { field: 'last_at', direction: 'desc' },
          limit: MAX_INVITATIONS,
        }),
      ])
      const people = await readAllDetails([...items, ...waiting].map(({ other_id }) => other_id))
      const matchOf = new Map(matches.map((match) => [match.other_id, match]))
      return {
        suggestions: items.flatMap((item) => {
          const other = people.get(item.other_id)
          const match = matchOf.get(item.other_id)
          const isInvited = match?.state === 'invited'
          if (!other || (match && !isInvited && !isOver(match, now()))) return []
          return [{ ...toStranger(item, other), state: isInvited ? 'invited' : 'new' }]
        }),
        invitations: waiting.flatMap((match) => {
          const other = people.get(match.other_id)
          return other ? [toStranger(match, other)] : []
        }),
        missingDreams: Math.max(0, MIN_MATCH_DREAMS - details.dreams),
        nextAt: new Date(quotaPeriods(now()).day.endsAt).toISOString(),
      }
    },

    async invite(viewer: Viewer, code: string): Promise<MatchChat | null> {
      const me = requireViewer(viewer)
      const match = await settle(async () => {
        const mine = await findMatch(me, code)
        if (mine) return mine.state === 'invited' ? null : acceptOnce(mine)
        const giveBack = await takeInvitation(me)
        const result = await inviteOnce(me, code).catch(async (error) => {
          await giveBack()
          throw error
        })
        if (result === undefined) await giveBack()
        return result
      })
      return match && view(me, match)
    },

    async skip(viewer: Viewer, code: string): Promise<void> {
      await dismiss(requireViewer(viewer), code, 'skipped')
    },

    async accept(viewer: Viewer, code: string): Promise<MatchChat> {
      const me = requireViewer(viewer)
      const match = await settle(async () => {
        const mine = await findMatch(me, code)
        if (!mine) throw notFound('邀請')
        return acceptOnce(mine)
      })
      return view(me, match)
    },

    async decline(viewer: Viewer, code: string): Promise<void> {
      await dismiss(requireViewer(viewer), code, 'declined')
    },

    async chats(viewer: Viewer, cursor?: string | null): Promise<Page<MatchChat>> {
      const user_id = requireViewer(viewer)
      const where = { user_id, state: ['open', 'closed', 'revealed'] } as const
      const page = await findPage(store.matches, { where }, 'last_at', PAGE_SIZE, cursor)
      return { ...page, items: await viewAll(user_id, page.items) }
    },

    async chat(viewer: Viewer, code: string): Promise<MatchChat> {
      const me = requireViewer(viewer)
      const match = await requireChat(me, code)
      if (match.state === 'revealed' && match.unread) await store.replace([swap('matches', match, { ...match, unread: 0 })])
      return view(me, match)
    },

    async messages(viewer: Viewer, code: string, cursor?: string | null): Promise<Page<MessageView>> {
      const me = requireViewer(viewer)
      await requireChat(me, code)
      const page = await findPage(store.messages, { where: { thread_id: code } }, 'created_at', MESSAGE_PAGE_SIZE, cursor)
      return { ...page, items: page.items.map((message) => toMessageView(message, me, now())) }
    },

    async send(viewer: Viewer, input: MatchMessageInput): Promise<MessageView> {
      const me = requireViewer(viewer)
      const { code } = input
      const client_id = requireText(input.clientId, '訊息代碼')
      const text = requireString(requireText(input.text, '訊息'), '訊息', MAX_MESSAGE_LENGTH).trim()
      const { message, receiver } = await settle(async () => {
        const [repeated] = await store.messages.find({ where: { user_id: me, client_id, thread_id: code }, limit: 1 })
        if (repeated) return { message: repeated, receiver: '' }
        const { mine, theirs } = await requireOpen(me, code)
        const time = now().toISOString()
        const message: Message = {
          id: createId(),
          thread_id: code,
          user_id: me,
          client_id,
          text,
          url: '',
          attachment: null,
          once: false,
          opened_at: '',
          opened_by: '',
          created_at: time > mine.last_at ? time : justAfter(mine.last_at),
        }
        // Both have written since the last exchange.
        const isExchange = theirs.has_written
        const news = {
          exchanges: mine.exchanges + (isExchange ? 1 : 0),
          last_message_id: message.id,
          last_at: message.created_at,
        }
        const isWritten = await store.replace(
          [
            swap('matches', mine, { ...mine, ...news, has_written: !isExchange }),
            swap('matches', theirs, { ...theirs, ...news, has_written: false, unread: theirs.unread + 1 }),
          ],
          [save('messages', message)],
        )
        return isWritten ? { message, receiver: theirs.user_id } : undefined
      })
      if (receiver) tell(receiver, code)
      return toMessageView(message, me, now())
    },

    async read(viewer: Viewer, code: string, messageId: string): Promise<void> {
      const me = requireViewer(viewer)
      const message = await store.messages.get(messageId)
      const receiver = await settle(async () => {
        const mine = await requireChat(me, code)
        if (message?.thread_id !== code) throw notFound('訊息')
        if (message.created_at <= mine.read_at) return ''
        const fromOther = { thread_id: code, user_id: mine.other_id }
        const [theirs, unread, [seen]] = await Promise.all([
          findMatch(mine.other_id, code),
          store.messages.count({ where: fromOther, range: { field: 'created_at', from: justAfter(message.created_at) } }),
          store.messages.find({
            where: fromOther,
            range: { field: 'created_at', to: message.created_at },
            orderBy: { field: 'created_at', direction: 'desc' },
            limit: 1,
          }),
        ])
        const isReceipt = theirs && seen && isOpen(mine, now()) && theirs.read_up_to !== seen.id
        const isWritten = await store.replace([
          swap('matches', mine, { ...mine, unread, read_at: message.created_at }),
          ...(isReceipt ? [swap('matches', theirs, { ...theirs, read_up_to: seen.id })] : []),
        ])
        return isWritten ? (isReceipt ? theirs.user_id : '') : undefined
      })
      if (receiver) tell(receiver, code)
    },

    async setReveal(viewer: Viewer, code: string, wants: boolean): Promise<MatchChat> {
      const me = requireViewer(viewer)
      const receiver = await settle(async () => {
        if ((await requireChat(me, code)).state === 'revealed') return ''
        const { mine, theirs } = await requireOpen(me, code)
        if (stageOf(mine.exchanges) < 4) throw new DomainError('conflict', '再多聊一些才能認出彼此', 'too_early')
        if (mine.wants_reveal === wants) return ''
        const after: Match = { ...mine, wants_reveal: wants }
        const theirsAfter: Match = { ...theirs, other_wants_reveal: wants }
        const isWritten = await tryWrite(
          store,
          wants && theirs.wants_reveal
            ? await revealChanges(store, createId, { mine, after, theirs, theirsAfter })
            : [swap('matches', mine, after), swap('matches', theirs, theirsAfter)],
        )
        return isWritten ? theirs.user_id : undefined
      })
      if (receiver) tell(receiver, code)
      return view(me, await requireChat(me, code))
    },

    close: async (viewer: Viewer, code: string): Promise<void> => end(requireViewer(viewer), code, false),

    block: async (viewer: Viewer, code: string): Promise<void> => end(requireViewer(viewer), code, true),

    async report(viewer: Viewer, { code, messageId, reason, note }: MatchReportInput): Promise<void> {
      const { id: user_id } = await requireUser(store, viewer)
      const mine = await findMatch(user_id, code)
      if (!mine || mine.other_id.startsWith(GONE_PERSON)) throw notFound('聊天')
      const message = messageId === null ? null : await store.messages.get(messageId)
      if (messageId !== null && (message?.thread_id !== code || message.user_id !== mine.other_id)) throw notFound('訊息')
      const report: Report = {
        id: createId(),
        user_id,
        reported_id: mine.other_id,
        type: message ? 'message' : 'match',
        reason: requireValid(reason, isReportReason, '檢舉原因'),
        note: requireString(note, '說明', MAX_REPORT_NOTE_LENGTH).trim(),
        message: message && { text: message.text, attachment: null },
        comment: null,
        created_at: now().toISOString(),
      }
      await store.commit([save('reports', report)])
    },
  }
}
