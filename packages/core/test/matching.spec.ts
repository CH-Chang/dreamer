import { describe, expect, it } from 'vitest'
import {
  DAILY_INVITATIONS,
  DAILY_SUGGESTIONS,
  GENDERS,
  MAX_OPEN_MATCHES,
  save,
  toFits,
  type Dependencies,
  type Gender,
  type MatchProfileInput,
} from '../src'
import { ADMIN, google, OTHER, OWNER, rejects, setup } from './setup'

const DAY = 86_400_000
const texts = ['我在海邊被怪物追趕', '電梯掉下去，我一直墜落', '在森林裡迷路，遇見一隻貓']

const details = (fields: Partial<MatchProfileInput> = {}): MatchProfileInput => ({
  gender: 'female',
  birthYear: 1997,
  region: 'taipei',
  friends: [],
  romance: null,
  wantedRegions: [],
  minAge: 18,
  maxAge: null,
  ...fields,
})

async function withMatching(overrides: Partial<Dependencies> = {}) {
  const fixture = await setup(overrides)
  const { app, clock, signals } = fixture
  const { matching } = app
  const pass = (days: number) => {
    clock.now = new Date(Date.parse(clock.now) + days * DAY).toISOString()
  }
  const dreamAll = async (viewer: string, descriptions = texts) => {
    const ids: string[] = []
    for (const description of descriptions) {
      ids.push((await app.dreams.create(viewer, { date: '2026-08-05', description, visibility: 'public' })).id)
    }
    return ids
  }
  const enter = async (viewer: string, fields?: Partial<MatchProfileInput>) => {
    await dreamAll(viewer)
    return matching.join(viewer, details(fields))
  }
  const signUp = async (handle: string) => (await app.users.signIn(google(handle, { handle, acceptedTerms: true }))).id
  const suggested = async (viewer: string) => (await matching.today(viewer)).suggestions
  const meet = async () => {
    const [{ code }] = await suggested(OWNER)
    await matching.invite(OWNER, code)
    await matching.accept(OTHER, code)
    return code
  }
  let sent = 0
  const say = (viewer: string, code: string, text = '嗨') =>
    matching.send(viewer, { code, clientId: `client-${++sent}`, text })
  const exchange = async (code: string, times: number) => {
    for (let count = 0; count < times; count++) {
      await say(OWNER, code)
      await say(OTHER, code)
    }
  }
  const signalsTo = (id: string) => signals.filter(({ to }) => to === id)
  return { ...fixture, matching, pass, dreamAll, enter, signUp, suggested, meet, say, exchange, signalsTo }
}

const withPair = async () => {
  const fixture = await withMatching()
  await fixture.enter(OWNER)
  await fixture.enter(OTHER, { gender: 'male', birthYear: 1994, region: 'tainan' })
  return fixture
}

describe('joining', () => {
  it('keeps the details for their owner', async () => {
    const { matching } = await withMatching()
    expect(await matching.profile(OWNER)).toBeNull()
    const input = details({ friends: ['female'], romance: [], wantedRegions: ['taipei', 'overseas'], maxAge: 40 })
    const joined = { ...input, joinedAt: '2026-08-10T04:00:00.000Z', genderChangeableAt: null }
    expect(await matching.join(OWNER, input)).toEqual(joined)
    expect(await matching.profile(OWNER)).toEqual(joined)
    await rejects(matching.join(null, input), 'unauthenticated')
  })

  it('refuses wrong details and anyone who may be under 18', async () => {
    const { matching } = await withMatching()
    const wrong: Partial<MatchProfileInput>[] = [
      { birthYear: 2008 },
      { birthYear: 2030 },
      { birthYear: 1800 },
      { birthYear: 1990.5 },
      { gender: 'x' as Gender },
      { region: 'x' as 'taipei' },
      { friends: null, romance: null },
      { friends: ['private'] },
      { wantedRegions: ['x' as 'taipei'] },
      { minAge: 17 },
      { minAge: 40, maxAge: 30 },
    ]
    for (const fields of wrong) await rejects(matching.join(OWNER, details(fields)), 'invalid')
    expect(await matching.join(OWNER, details({ birthYear: 2007 }))).toMatchObject({ birthYear: 2007 })
  })

  it('lets the gender change once in 30 days, also by leaving', async () => {
    const { matching, pass } = await withMatching()
    await matching.join(OWNER, details())
    const changed = await matching.join(OWNER, details({ gender: 'male' }))
    expect(changed.genderChangeableAt).toBe('2026-09-09T04:00:00.000Z')
    await rejects(matching.join(OWNER, details()), 'conflict')
    expect(await matching.join(OWNER, details({ gender: 'male', region: 'yilan' }))).toMatchObject({ region: 'yilan' })
    pass(31)
    expect(await matching.join(OWNER, details())).toMatchObject({ gender: 'female' })

    await matching.join(OTHER, details())
    await matching.leave(OTHER)
    expect((await matching.join(OTHER, details({ gender: 'male' }))).genderChangeableAt).not.toBeNull()
    await matching.leave(OTHER)
    await rejects(matching.join(OTHER, details()), 'quota')
  })

  it('removes everything at once when leaving, but no open chat', async () => {
    const { matching, store, signUp, enter, suggested, meet, say } = await withPair()
    const code = await meet()
    const third = await signUp('third')
    await enter(third)
    for (const suggestion of await suggested(third)) await matching.invite(third, suggestion.code)
    expect(await store.matches.count()).toBe(6)
    await matching.leave(OWNER)
    await matching.leave(OTHER)
    expect(await matching.profile(OWNER)).toBeNull()
    expect(await store.matchTraits.count({ where: { user_id: [OWNER, OTHER] } })).toBe(0)
    expect(await store.matchLists.get(OWNER)).toBeNull()
    expect((await store.matches.find()).map(({ state }) => state)).toEqual(['open', 'open'])
    expect(await suggested(third)).toEqual([])
    await rejects(matching.today(OWNER), 'conflict')
    await say(OWNER, code)
    const stranger = { ageBand: '', region: null, gender: null }
    expect(await matching.chat(OTHER, code)).toMatchObject({ state: 'open', stranger })
  })
})

describe('suggestions', () => {
  it('need three public dreams and never count a private one', async () => {
    const { matching, app, dreamAll, enter, suggested } = await withMatching()
    await enter(OWNER)
    await matching.join(OTHER, details())
    expect(await matching.today(OTHER)).toMatchObject({ missingDreams: 3, suggestions: [] })
    const [first, second] = await dreamAll(OTHER, texts.slice(0, 2))
    await app.dreams.create(OTHER, { date: '2026-08-05', description: texts[2], visibility: 'private' })
    expect(await matching.today(OTHER)).toMatchObject({ missingDreams: 1, suggestions: [] })
    await dreamAll(OTHER, [texts[2]])
    expect(await suggested(OTHER)).toHaveLength(1)
    await app.dreams.update(OTHER, first, { visibility: 'private' })
    await app.dreams.delete(OTHER, second)
    expect((await matching.today(OTHER)).missingDreams).toBe(2)
  })

  it('forget a dream at once when a lost picture makes it private', async () => {
    const { app, store, clock, enter, addArtwork, open } = await withMatching()
    await enter(OWNER)
    await addArtwork({ url: 'drive://1' })
    expect(await store.matchTraits.get(open.id)).not.toBeNull()
    clock.now = '2026-08-10T06:00:00.000Z'
    await app.artworks.markLost('drive://1')
    expect(await store.dreams.get(open.id)).toMatchObject({ visibility: 'private' })
    expect(await store.matchTraits.get(open.id)).toBeNull()
    expect(await store.matchProfiles.get(OWNER)).toMatchObject({ dreams: 3 })
  })

  it('show only what may be known, best first, and stay for the day', async () => {
    const { matching, signUp, enter, suggested, dreamAll, pass } = await withPair()
    const far = await signUp('far')
    await dreamAll(far, ['考試的考卷不見了', '牙齒掉了，我在海邊', '下雪的山上'])
    await matching.join(far, details({ gender: 'private' }))
    const list = await suggested(OWNER)
    expect(list).toHaveLength(2)
    expect(list[0]).toEqual({
      code: expect.any(String),
      alias: expect.stringMatching(/.的./),
      seed: expect.any(String),
      ageBand: '30 到 34 歲',
      region: 'tainan',
      gender: 'male',
      likeness: 'strong',
      omens: expect.any(Array),
      state: 'new',
    })
    expect(list[0].omens).toHaveLength(4)
    expect(list[1]).toMatchObject({ gender: null, omens: ['sea'] })
    await enter(await signUp('late'))
    expect(await suggested(OWNER)).toEqual(list)
    expect((await matching.today(OWNER)).nextAt).toBe('2026-08-10T16:00:00.000Z')
    pass(1)
    const next = await suggested(OWNER)
    expect(next).toHaveLength(3)
    expect(next.map(({ code }) => code)).not.toContain(list[0].code)
  })

  it('are limited for the day', async () => {
    const { signUp, suggested, enter } = await withMatching()
    for (let index = 0; index < DAILY_SUGGESTIONS + 2; index++) await enter(await signUp(`guest_${index}`))
    await enter(OWNER)
    expect(await suggested(OWNER)).toHaveLength(DAILY_SUGGESTIONS)
  })

  it('fit region and age both ways', async () => {
    const cases: [Partial<MatchProfileInput>, Partial<MatchProfileInput>, boolean][] = [
      [{}, {}, true],
      [{ wantedRegions: ['yilan'] }, { region: 'yilan' }, true],
      [{ wantedRegions: ['yilan'] }, {}, false],
      [{}, { wantedRegions: ['yilan'] }, false],
      [{ minAge: 28, maxAge: 28 }, {}, true],
      [{ minAge: 29 }, {}, false],
      [{ maxAge: 27 }, {}, false],
      [{}, { minAge: 29 }, false],
      [{}, { maxAge: 27 }, false],
    ]
    for (const [mine, theirs, fits] of cases) {
      const { enter, suggested } = await withMatching()
      await enter(OWNER, mine)
      await enter(OTHER, theirs)
      for (const viewer of [OWNER, OTHER]) {
        expect(await suggested(viewer), JSON.stringify([mine, theirs])).toHaveLength(fits ? 1 : 0)
      }
    }
  })

  it('need the same wish on both sides, whatever the genders', async () => {
    const wishes: Pick<MatchProfileInput, 'friends' | 'romance'>[] = [
      { friends: [], romance: null },
      { friends: null, romance: [] },
      { friends: null, romance: ['female'] },
      { friends: null, romance: ['male', 'nonbinary'] },
      { friends: ['female'], romance: ['male'] },
    ]
    const { store, enter, suggested } = await withMatching()
    await enter(OWNER)
    await enter(OTHER)
    const owner = (await store.matchProfiles.get(OWNER))!
    const other = (await store.matchProfiles.get(OTHER))!
    const wants = (genders: Gender[] | null, gender: Gender) =>
      genders !== null && (!genders.length || genders.includes(gender))
    for (const a of GENDERS) {
      for (const b of GENDERS) {
        for (const mine of wishes) {
          for (const theirs of wishes) {
            await store.commit([
              save('matchProfiles', { ...owner, gender: a, fits: toFits(a, mine) }),
              save('matchProfiles', { ...other, gender: b, fits: toFits(b, theirs) }),
              save('matchLists', { id: OWNER, day: '', items: [] }),
              save('matchLists', { id: OTHER, day: '', items: [] }),
            ])
            const fits =
              (wants(mine.friends, b) && wants(theirs.friends, a)) || (wants(mine.romance, b) && wants(theirs.romance, a))
            for (const viewer of [OWNER, OTHER]) {
              expect(await suggested(viewer), JSON.stringify([a, mine, b, theirs])).toHaveLength(fits ? 1 : 0)
            }
          }
        }
      }
    }
  })

  it('never bring people together who know, avoid or no longer see each other', async () => {
    type Fixture = Awaited<ReturnType<typeof withPair>>
    const reasons: Record<string, (fixture: Fixture) => Promise<unknown>> = {
      following: ({ app }) => app.social.follow(OWNER, 'other'),
      'being followed': ({ app }) => app.social.follow(OTHER, 'owner'),
      blocking: ({ app }) => app.social.block(OWNER, 'other'),
      'being blocked': ({ app }) => app.social.block(OTHER, 'owner'),
      'a conversation': ({ app }) => app.messages.send(OTHER, { handle: 'owner', clientId: 'x', text: '嗨' }),
      'a report': ({ app }) => app.social.report(OTHER, { type: 'user', target: 'owner', reason: 'spam', note: '' }),
      'long absence': async ({ store }) =>
        store.commit([save('matchProfiles', { ...(await store.matchProfiles.get(OTHER))!, seen_on: '2026-07-01' })]),
      'details changed today': ({ matching }) => matching.join(OTHER, details({ region: 'keelung' , gender: 'male' })),
      leaving: ({ matching }) => matching.leave(OTHER),
      'a deleted account': ({ app }) => app.users.deleteAccount(OTHER, 'other'),
    }
    for (const [reason, happen] of Object.entries(reasons)) {
      const fixture = await withPair()
      await happen(fixture)
      expect(await fixture.suggested(OWNER), reason).toEqual([])
    }
  })

  it('follow a change of details from the next day on', async () => {
    const { matching, suggested, pass } = await withPair()
    const today = await suggested(OWNER)
    await matching.join(OWNER, details({ wantedRegions: ['kinmen'] }))
    expect(await suggested(OWNER)).toEqual(today)
    pass(1)
    expect(await suggested(OWNER)).toEqual([])
  })
})

describe('comparing by meaning', () => {
  const createEmbed = (log: string[][] = []) => async (all: string[]) => {
    log.push(all)
    return all.map((text) =>
      Array.from({ length: 1024 }, (_, index) => Math.sin((text.includes('海') ? 1 : 7) * (index + 1) * 1.7)),
    )
  }

  it('sends the public dreams of joined people only, and an edited one again', async () => {
    const log: string[][] = []
    const { app, matching, dreamAll, pass } = await withMatching({ embed: createEmbed(log) })
    const [id] = await dreamAll(OWNER)
    expect(log).toEqual([])
    await matching.join(OWNER, details())
    expect(log.flat()).toHaveLength(4)
    expect(log.flat().join()).not.toContain('private dream')
    log.length = 0
    await matching.today(OWNER)
    expect(log).toEqual([])
    pass(0.1)
    await app.dreams.update(OWNER, id, { description: '新的夢' })
    expect(log).toEqual([[expect.stringContaining('新的夢')]])
    log.length = 0
    await app.dreams.create(OWNER, { date: '2026-08-05', description: '秘密', visibility: 'private' })
    expect(log).toEqual([])
  })

  it('finds alike dreams without a shared omen', async () => {
    const plain = ['藍色的房間', '藍色的帽子', '藍色的椅子']
    const { matching, dreamAll, suggested } = await withMatching({ embed: createEmbed() })
    for (const viewer of [OWNER, OTHER]) {
      await dreamAll(viewer, plain)
      await matching.join(viewer, details())
    }
    expect(await suggested(OWNER)).toMatchObject([{ likeness: 'strong', omens: [] }])
  })

  it('fails no dream and is tried again by the next visit', async () => {
    let isDown = true
    const works = createEmbed()
    const embed = async (all: string[]) => (isDown ? Promise.reject(new Error('down')) : works(all))
    const running: Promise<unknown>[] = []
    const { store, enter, matching } = await withMatching({ embed, runLater: (work) => running.push(work) })
    const { error } = console
    console.error = () => {}
    await enter(OWNER)
    await Promise.all(running)
    console.error = error
    expect((await store.matchTraits.find()).map(({ signs }) => signs)).toEqual(['', '', '', ''])
    isDown = false
    await matching.today(OWNER)
    await Promise.all(running)
    expect((await store.matchTraits.find()).every(({ signs }) => signs.length === 256)).toBe(true)
    expect((await store.matchProfiles.get(OWNER))!.signs).toHaveLength(256)
  })

  it('stops at the cap of the site', async () => {
    const log: string[][] = []
    const { counters, matching, dreamAll } = await withMatching({ embed: createEmbed(log) })
    await dreamAll(OWNER)
    await counters.take({ id: 'embed:2026-08-10', limit: 2_500_000, expiresAt: Date.now() + DAY, amount: 2_500_000 })
    await matching.join(OWNER, details())
    expect(log).toEqual([])
  })
})

describe('invitations', () => {
  it('wait for an answer, and open at once when both invite', async () => {
    const { matching, app, suggested, signalsTo } = await withPair()
    const [{ code }] = await suggested(OWNER)
    const [{ code: theirCode }] = await suggested(OTHER)
    expect(await matching.invite(OWNER, code)).toBeNull()
    expect(await matching.invite(OWNER, code)).toBeNull()
    expect(await suggested(OWNER)).toMatchObject([{ code, state: 'invited' }])
    expect(signalsTo(OTHER)).toEqual([{ to: OTHER, type: 'match', code }])
    expect(await matching.today(OTHER)).toMatchObject({ suggestions: [], invitations: [{ code, ageBand: '25 到 29 歲' }] })
    expect((await app.messages.unread(OTHER)).matches).toBe(1)
    expect(await matching.invite(OTHER, theirCode)).toMatchObject({ code, state: 'open', stage: 1 })
    expect(signalsTo(OWNER)).toEqual([{ to: OWNER, type: 'match', code }])
    expect(await matching.chats(OWNER)).toMatchObject({ items: [{ code, exchanges: 0, nextStageAt: 5, unread: 0 }] })
    await rejects(matching.accept(OWNER, 'missing'), 'not-found')
  })

  it('make one chat when both invite in the same moment', async () => {
    const { matching, store, suggested } = await withPair()
    const [mine] = await suggested(OWNER)
    const [theirs] = await suggested(OTHER)
    await Promise.all([matching.invite(OWNER, mine.code), matching.invite(OTHER, theirs.code)])
    const rows = await store.matches.find()
    expect(rows.map(({ state }) => state)).toEqual(['open', 'open'])
    expect(new Set(rows.map(({ code }) => code)).size).toBe(1)
  })

  it('are declined silently and for good', async () => {
    const { matching, suggested, signalsTo, pass } = await withPair()
    const [{ code }] = await suggested(OWNER)
    await matching.invite(OWNER, code)
    await matching.decline(OTHER, code)
    expect(signalsTo(OWNER)).toEqual([])
    expect(await suggested(OWNER)).toMatchObject([{ state: 'invited' }])
    expect((await matching.today(OTHER)).invitations).toEqual([])
    await rejects(matching.accept(OTHER, code), 'not-found')
    pass(40)
    await suggested(OWNER)
    expect(await suggested(OTHER)).toEqual([])
    expect(await suggested(OWNER)).toEqual([])
  })

  it('leave no trace with someone who skipped or blocked the person', async () => {
    for (const avoid of ['skip', 'block'] as const) {
      const { matching, app, suggested, signalsTo } = await withPair()
      const [{ code }] = await suggested(OWNER)
      const [{ code: theirCode }] = await suggested(OTHER)
      if (avoid === 'skip') await matching.skip(OTHER, theirCode)
      else await app.social.block(OTHER, 'owner')
      expect(await suggested(OWNER)).toMatchObject([{ code, state: 'new' }])
      expect(await matching.invite(OWNER, code)).toBeNull()
      expect(signalsTo(OTHER)).toEqual([])
      expect((await matching.today(OTHER)).invitations).toEqual([])
    }
  })

  it('are possible again 30 days after skipping', async () => {
    const { matching, suggested, pass } = await withPair()
    await matching.skip(OWNER, (await suggested(OWNER))[0].code)
    expect(await suggested(OWNER)).toEqual([])
    pass(29)
    for (const viewer of [OWNER, OTHER]) expect(await suggested(viewer)).toEqual([])
    pass(2)
    expect(await suggested(OTHER)).toHaveLength(1)
    expect(await suggested(OWNER)).toHaveLength(1)
  })

  it('are limited for a day, and a suggestion ends with it', async () => {
    const { matching, counters, suggested, pass } = await withPair()
    const [{ code }] = await suggested(OWNER)
    const slot = { id: `match-invite:${OWNER}:2026-08-10`, limit: DAILY_INVITATIONS, expiresAt: Date.now() + DAY }
    for (let count = 0; count < DAILY_INVITATIONS; count++) await counters.take(slot)
    await rejects(matching.invite(OWNER, code), 'quota')
    pass(1)
    await rejects(matching.invite(OWNER, code), 'not-found')
  })

  it('open no more than the allowed number of chats', async () => {
    const { matching, store, suggested, pass } = await withPair()
    const [{ code }] = await suggested(OWNER)
    await matching.invite(OWNER, code)
    const [row] = await store.matches.find()
    await store.commit(
      Array.from({ length: MAX_OPEN_MATCHES }, (_, index) =>
        save('matches', { ...row, id: `m${index}`, code: `c${index}`, other_id: `u${index}`, state: 'open' }),
      ),
    )
    await rejects(matching.accept(OTHER, code), 'conflict')
    pass(8)
    expect(await matching.accept(OTHER, code)).toMatchObject({ state: 'open' })
  })
})

describe('the anonymous chat', () => {
  it('counts an exchange only when both have written', async () => {
    const { matching, meet, say } = await withPair()
    const code = await meet()
    const count = async () => (await matching.chat(OWNER, code)).exchanges
    for (let index = 0; index < 5; index++) await say(OWNER, code)
    expect(await count()).toBe(0)
    await say(OTHER, code)
    expect(await count()).toBe(1)
    await say(OTHER, code)
    expect(await count()).toBe(1)
    await say(OWNER, code)
    expect(await count()).toBe(2)
  })

  it('keeps every message sent at once, and a repeated one once', async () => {
    const { matching, meet, say } = await withPair()
    const code = await meet()
    await Promise.all([say(OWNER, code), say(OTHER, code), say(OWNER, code)])
    const again = { code, clientId: 'same', text: '嗨' }
    const first = await matching.send(OWNER, again)
    expect(await matching.send(OWNER, again)).toEqual(first)
    const { items } = await matching.messages(OTHER, code)
    expect(new Set(items.map(({ created_at }) => created_at)).size).toBe(4)
    expect(await matching.chat(OTHER, code)).toMatchObject({ unread: 3, last: { id: first.id, is_mine: false } })
  })

  it('tells what was read', async () => {
    const { matching, app, meet, say } = await withPair()
    const code = await meet()
    const first = await say(OWNER, code)
    await say(OWNER, code)
    expect((await app.messages.unread(OTHER)).matches).toBe(1)
    await matching.read(OTHER, code, first.id)
    expect((await matching.chat(OTHER, code)).unread).toBe(1)
    expect((await matching.chat(OWNER, code)).readUpTo).toBe(first.id)
    await rejects(matching.read(ADMIN, code, first.id), 'not-found')
    await rejects(matching.read(OTHER, code, 'missing'), 'not-found')
  })

  it('belongs to two people only', async () => {
    const { matching, app, meet, say } = await withPair()
    const code = await meet()
    const { id } = await say(OWNER, code)
    for (const [viewer, error] of [[ADMIN, 'not-found'], [null, 'unauthenticated']] as const) {
      await rejects(matching.chat(viewer, code), error)
      await rejects(matching.messages(viewer, code), error)
      await rejects(matching.send(viewer, { code, clientId: 'c', text: '嗨' }), error)
      await rejects(matching.setReveal(viewer, code, true), error)
      await rejects(matching.close(viewer, code), error)
      await rejects(matching.block(viewer, code), error)
      await rejects(matching.report(viewer, { code, messageId: null, reason: 'spam', note: '' }), error)
    }
    await rejects(app.messages.unsend(OWNER, id), 'not-found')
    await rejects(app.messages.open(OTHER, `~${code}`), 'not-found')
    await rejects(app.social.report(OTHER, { type: 'message', target: id, reason: 'spam', note: '' }), 'not-found')
    await rejects(matching.send(OWNER, { code, clientId: 'c', text: '  ' }), 'invalid')
  })

  it('closes after seven quiet days, with a notice on the last', async () => {
    const { matching, app, meet, say, pass } = await withPair()
    const code = await meet()
    const { created_at } = await say(OWNER, code)
    expect((await matching.chat(OTHER, code)).closesAt).toBeNull()
    pass(6.5)
    const closesAt = new Date(Date.parse(created_at) + 7 * DAY).toISOString()
    expect(await matching.chat(OTHER, code)).toMatchObject({ state: 'open', closesAt })
    pass(1)
    expect(await matching.chat(OTHER, code)).toMatchObject({ state: 'closed', closesAt: null, unread: 0 })
    expect((await app.messages.unread(OTHER)).matches).toBe(0)
    await rejects(say(OTHER, code), 'conflict')
    await rejects(matching.setReveal(OTHER, code, true), 'conflict')
  })

  it('ends for both when one leaves or blocks, which looks the same', async () => {
    for (const end of ['close', 'block'] as const) {
      const { matching, app, meet, say, exchange, signalsTo, suggested, pass } = await withPair()
      const code = await meet()
      await exchange(code, 5)
      const { length } = signalsTo(OTHER)
      await matching[end](OWNER, code)
      expect(signalsTo(OTHER).slice(length)).toEqual([{ to: OTHER, type: 'match', code }])
      expect(await matching.chat(OTHER, code)).toMatchObject({ state: 'closed', dreams: null, unread: 0 })
      await rejects(say(OTHER, code), 'conflict')
      expect((await app.social.blocked(OWNER)).items).toHaveLength(end === 'block' ? 1 : 0)
      expect((await app.social.blocked(OTHER)).items).toEqual([])
      expect(await app.users.author(OWNER, 'other')).toMatchObject({ handle: 'other' })
      pass(40)
      await suggested(OTHER)
      expect(await suggested(OWNER)).toEqual([])
    }
  })

  it('lists a blocked stranger by the alias until unblocked', async () => {
    const { matching, app, meet } = await withPair()
    const code = await meet()
    const { stranger } = await matching.chat(OWNER, code)
    await app.social.follow(OTHER, 'owner')
    await matching.block(OWNER, code)
    const nobody = { follows: false, followedBy: false, blocked: false }
    expect((await app.social.blocked(OWNER)).items).toEqual([
      { handle: `~${code}`, name: stranger.alias, avatar_url: '', bio: '', ...nobody, blocked: true },
    ])
    expect((await app.dreams.listPublic(OWNER, 'other')).items).not.toEqual([])
    await rejects(app.social.unblock(ADMIN, `~${code}`), 'not-found')
    expect(await app.social.unblock(OWNER, `~${code}`)).toEqual(nobody)
    expect((await app.social.blocked(OWNER)).items).toEqual([])
  })

  it('is reported without telling who it was, but admins see both', async () => {
    const { matching, app, meet, say } = await withPair()
    const code = await meet()
    const mine = await say(OWNER, code)
    const theirs = await say(OTHER, code, '壞話')
    const report = { code, messageId: null, reason: 'harassment', note: '' } as const
    expect(await matching.report(OWNER, report)).toBeUndefined()
    expect(await matching.report(OWNER, { ...report, messageId: theirs.id })).toBeUndefined()
    await rejects(matching.report(OWNER, { ...report, messageId: mine.id }), 'not-found')
    const people = { reporter: { handle: 'owner' }, reported: { handle: 'other' } }
    const { items } = await app.social.reports(ADMIN)
    expect(items).toHaveLength(2)
    expect(items.find(({ type }) => type === 'match')).toMatchObject({ ...people, message: null })
    expect(items.find(({ type }) => type === 'message')).toMatchObject({
      ...people,
      message: { text: '壞話', attachment: null },
    })
  })
})

describe('recognizing each other', () => {
  it('waits for the last stage and for both, and can be taken back', async () => {
    const { matching, app, meet, exchange, say, signalsTo } = await withPair()
    const code = await meet()
    await exchange(code, 29)
    await rejects(matching.setReveal(OWNER, code, true), 'conflict')
    await exchange(code, 1)
    const pressed = { stage: 4, wantsReveal: true, handle: null, nextStageAt: null }
    expect(await matching.setReveal(OWNER, code, true)).toMatchObject(pressed)
    expect(await matching.chat(OTHER, code)).toMatchObject({ otherWantsReveal: true, handle: null })
    await matching.setReveal(OWNER, code, false)
    expect(await matching.setReveal(OTHER, code, true)).toMatchObject({ otherWantsReveal: false, handle: null })
    const last = await say(OTHER, code, '最後')
    expect(await matching.setReveal(OWNER, code, true)).toMatchObject({ handle: 'other', state: 'closed' })
    expect(signalsTo(OTHER).at(-1)).toEqual({ to: OTHER, type: 'match', code })

    expect((await app.messages.unread(OTHER)).matches).toBe(1)
    expect(await matching.chat(OTHER, code)).toMatchObject({ handle: 'owner' })
    expect((await app.messages.unread(OTHER)).matches).toBe(0)
    expect((await app.messages.conversations(OWNER, 'open')).items).toMatchObject([
      { person: { handle: 'other' }, state: 'open', last: { text: '最後' } },
    ])
    expect((await app.messages.list(OWNER, 'other')).items[0]).toMatchObject({ id: last.id, is_mine: false })
    await rejects(say(OWNER, code), 'conflict')
    await rejects(matching.block(OWNER, code), 'conflict')
    await app.messages.send(OWNER, { handle: 'other', clientId: 'later', text: '你好' })
    await app.social.block(OTHER, 'owner')
    expect((await matching.chat(OWNER, code)).handle).toBeNull()
  })

  it('happens once when both press in the same moment', async () => {
    const { matching, app, meet, exchange } = await withPair()
    const code = await meet()
    await exchange(code, 30)
    await Promise.all([matching.setReveal(OWNER, code, true), matching.setReveal(OTHER, code, true)])
    expect((await matching.chat(OWNER, code)).handle).toBe('other')
    expect((await app.messages.conversations(OTHER, 'open')).items).toHaveLength(1)
  })

  it('adds the history to a conversation the two already have', async () => {
    const { matching, app, meet, exchange } = await withPair()
    const code = await meet()
    await exchange(code, 30)
    await app.messages.send(OTHER, { handle: 'owner', clientId: 'x', text: '你好' })
    await matching.setReveal(OWNER, code, true)
    await matching.setReveal(OTHER, code, true)
    let total = 0
    let cursor: string | null = null
    do {
      const page: Awaited<ReturnType<typeof app.messages.list>> = await app.messages.list(OWNER, 'other', cursor)
      total += page.items.length
      cursor = page.nextCursor
    } while (cursor)
    expect(total).toBe(61)
    expect((await app.messages.conversations(OWNER, 'open')).items).toMatchObject([{ state: 'open' }])
  })

  it('ends the chat instead when one blocks the account of the other', async () => {
    const { matching, app, meet, exchange } = await withPair()
    const code = await meet()
    await exchange(code, 30)
    await app.social.block(OTHER, 'owner')
    await matching.setReveal(OTHER, code, true)
    expect(await matching.setReveal(OWNER, code, true)).toMatchObject({ handle: null, state: 'closed' })
    expect((await app.messages.conversations(OWNER, 'open')).items).toEqual([])
  })
})

describe('anonymity', () => {
  const people = {
    [OWNER]: { handle: 'moonwalker', name: '林小夜', gender: 'female', birthYear: 1991, romance: ['male'] },
    [OTHER]: { handle: 'stargazer', name: '王大海', gender: 'male', birthYear: 1993, romance: ['female'] },
  } satisfies Record<string, { handle: string; name: string; gender: Gender; birthYear: number; romance: Gender[] }>

  it('holds in every answer, error and signal at every stage', async () => {
    const { matching, app, store, signals, dreamAll, exchange } = await withMatching()
    const secrets: Record<string, string[]> = {}
    for (const [id, { handle, name, ...rest }] of Object.entries(people)) {
      const bio = `我是${name}，找我 @${handle} 或 ${handle}@mail.example，https://site.example/${handle}`
      const user = { ...(await store.users.get(id))!, handle, name, bio, avatar_url: `drive://avatar-${handle}` }
      await store.commit([save('users', user)])
      const dreams = await dreamAll(id, texts.map((text) => `${text}，${name}說 ${handle} 見 www.site.example/a @${handle}`))
      await matching.join(id, details({ ...rest, friends: null }))
      secrets[id] = [id, handle, name, 'site.example', 'mail.example', 'drive://', String(rest.birthYear), ...dreams]
    }

    const reads = (viewer: string, code: string): Record<string, () => Promise<unknown>> => ({
      today: () => matching.today(viewer),
      invite: () => matching.invite(viewer, code),
      accept: () => matching.accept(viewer, code),
      decline: () => matching.decline(viewer, code),
      skip: () => matching.skip(viewer, code),
      chats: () => matching.chats(viewer),
      chat: () => matching.chat(viewer, code),
      messages: () => matching.messages(viewer, code),
      reveal: () => matching.setReveal(viewer, code, false),
      report: () => matching.report(viewer, { code, messageId: null, reason: 'other', note: '' }),
      unread: () => app.messages.unread(viewer),
      blocked: () => app.social.blocked(viewer),
      open: () => app.messages.open(viewer, `~${code}`),
      person: () => app.users.author(viewer, `~${code}`),
      follow: () => app.social.follow(viewer, `~${code}`),
      block: () => app.social.block(viewer, `~${code}`),
      conversations: () => app.messages.conversations(viewer, 'open'),
      requests: () => app.messages.conversations(viewer, 'requests'),
      data: async () => {
        const { conversations, blocked, matching: saved } = await app.users.exportData(viewer)
        return { conversations, blocked, aliases: saved.blocked, chats: saved.chats }
      },
    })
    const check = async (code: string, stage: string) => {
      for (const [viewer, other] of [[OWNER, OTHER], [OTHER, OWNER]]) {
        for (const [name, read] of Object.entries(reads(viewer, code))) {
          const answer = JSON.stringify(
            await read().catch(({ code, message, reason }) => ({ code, message, reason })),
          )
          for (const secret of secrets[other]) expect(answer ?? '', `${stage} ${name}`).not.toContain(secret)
          expect(answer ?? '', `${stage} ${name}`).not.toMatch(/romance|friends/)
        }
      }
      for (const { to: _, ...signal } of signals) expect(signal).toEqual({ type: 'match', code })
    }

    const [{ code }] = (await matching.today(OWNER)).suggestions
    await check(code, 'suggested')
    const first = await matching.chat(OTHER, code)
    expect(first).toMatchObject({ stage: 1, dreams: null, traits: null, handle: null })
    expect(first.stranger.seed).not.toBe((await matching.chat(OWNER, code)).stranger.seed)
    await exchange(code, 4)
    expect(await matching.chat(OWNER, code)).toMatchObject({ stage: 1, dreams: null, traits: null })
    await check(code, 'stage 1')

    await exchange(code, 1)
    const second = await matching.chat(OWNER, code)
    expect(second).toMatchObject({ stage: 2, traits: null })
    expect(second.dreams!.theirs.description).toMatch(new RegExp(`^(${texts.join('|')})，…說 … 見 … …$`))
    expect(Object.keys(second.dreams!.theirs)).toEqual(['title', 'description', 'date'])
    await check(code, 'stage 2')

    await exchange(code, 10)
    const third = await matching.chat(OWNER, code)
    expect(third).toMatchObject({ stage: 3, handle: null })
    expect(third.traits!.bio).toBe('我是…，找我 … 或 …，…')
    expect(third.traits!.theirs).toHaveLength(3)
    await check(code, 'stage 3')

    await exchange(code, 15)
    await matching.setReveal(OTHER, code, true)
    expect(await matching.chat(OWNER, code)).toMatchObject({ stage: 4, otherWantsReveal: true, handle: null })
    await check(code, 'stage 4')
    await matching.block(OWNER, code)
    await check(code, 'blocked')

    const reports = await app.social.reports(ADMIN)
    expect(reports.items.length).toBeGreaterThan(0)
    expect(JSON.stringify(reports)).not.toMatch(/romance|friends|1991|1993/)
  })

  it('gives a dream that is private again to nobody', async () => {
    const { matching, app, store, meet, exchange } = await withPair()
    const code = await meet()
    await exchange(code, 5)
    expect((await matching.chat(OWNER, code)).dreams).not.toBeNull()
    const [match] = await store.matches.find({ where: { user_id: OWNER } })
    await app.dreams.update(OTHER, match.other_dream_id, { visibility: 'private' })
    expect((await matching.chat(OWNER, code)).dreams).toBeNull()
  })
})

describe('own data', () => {
  it('has the own details and names strangers by alias', async () => {
    const { matching, app, meet, say } = await withPair()
    const code = await meet()
    await say(OTHER, code)
    const { alias } = (await matching.chat(OWNER, code)).stranger
    expect((await app.users.exportData(OWNER)).matching).toEqual({
      profile: await matching.profile(OWNER),
      blocked: [],
      chats: [{ alias, messages: [expect.objectContaining({ text: '嗨', is_mine: false })] }],
    })
  })

  it('goes away with the account, and a block keeps working', async () => {
    const { matching, app, store, meet, say, enter } = await withPair()
    const code = await meet()
    await say(OTHER, code)
    await matching.block(OWNER, code)
    await app.users.deleteAccount(OTHER, 'other')
    expect(await matching.chat(OWNER, code)).toMatchObject({ state: 'closed', stranger: { region: null } })
    expect((await matching.messages(OWNER, code)).items).toHaveLength(1)
    expect(await store.messages.count({ where: { user_id: OTHER } })).toBe(0)
    expect(await store.matchProfiles.get(OTHER)).toBeNull()
    expect(await store.matches.count({ where: { user_id: OTHER } })).toBe(0)

    await store.commit([save('users', { ...(await store.users.get(OWNER))!, id: OTHER, handle: 'back' })])
    await enter(OTHER)
    expect((await matching.today(OTHER)).suggestions).toEqual([])
    await app.users.deleteAccount(OWNER, 'owner')
    expect(await store.messages.count()).toBe(0)
  })
})
