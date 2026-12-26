import type { Dream, MatchDetails, MatchTraits } from '../domain/entities'
import { mergeSigns, toSigns } from '../domain/likeness'
import { findOmens, OMEN_KEYS } from '../domain/omens'
import { quotaPeriods } from '../domain/quotas'
import { remove, save, swap } from '../ports/store'
import type { Dependencies } from './context'
import { settle } from './settle'

// The newest dreams stand for a person.
const MAX_DREAMS = 10
const MAX_COMPARED_LENGTH = 1_500
// About 4,000 of the 10,000 neurons that are free each day.
const DAILY_LENGTH = 2_500_000

const textOf = ({ title, description }: Dream) => `${title}\n${description}`

const toTraits = (dream: Dream): MatchTraits => ({
  id: dream.id,
  user_id: dream.user_id,
  date: dream.date,
  omens: findOmens(textOf(dream)),
  signs: '',
  updated_at: dream.updated_at,
})

export function createMatchTraits({ store, counters, now, embed, runLater }: Dependencies) {
  const later = async (work: () => Promise<unknown>) => {
    const running = work().catch(console.error)
    if (runLater) runLater(running)
    else await running
  }

  const summarize = (userId: string) =>
    settle(async () => {
      const [profile, traits] = await Promise.all([
        store.matchProfiles.get(userId),
        store.matchTraits.find({ where: { user_id: userId } }),
      ])
      if (!profile) return true
      const own = new Set(traits.flatMap(({ omens }) => omens))
      const after: MatchDetails = {
        ...profile,
        dreams: traits.length,
        omens: OMEN_KEYS.filter((omen) => own.has(omen)),
        signs: mergeSigns(traits.map(({ signs }) => signs).filter(Boolean)),
      }
      return (await store.replace([swap('matchProfiles', profile, after)])) || undefined
    })

  // A dream may turn private, or its owner leave, between reading and writing.
  const removeStale = async (userId: string, ids: string[]) => {
    const [profile, open] = await Promise.all([
      store.matchProfiles.get(userId),
      store.dreams.keys({ where: { id: ids, visibility: 'public' } }),
    ])
    const stale = ids.filter((id) => !profile || !open.includes(id))
    if (stale.length) await store.commit(stale.map((id) => remove('matchTraits', id)))
  }

  const compareTexts = async (userId: string, traits: MatchTraits[], dreams: Dream[]) => {
    const missing = traits.filter(({ signs }) => !signs)
    if (!embed || !missing.length) return
    const texts = missing.map(({ id }) => textOf(dreams.find((dream) => dream.id === id)!).slice(0, MAX_COMPARED_LENGTH))
    const { day } = quotaPeriods(now())
    const amount = texts.join('').length
    if (!(await counters.take({ id: `embed:${day.name}`, limit: DAILY_LENGTH, expiresAt: day.endsAt, amount }))) return
    const vectors = await embed(texts)
    await store.replace(missing.map((before, index) => swap('matchTraits', before, { ...before, signs: toSigns(vectors[index]) })))
    await summarize(userId)
  }

  // Brings the traits of a person in line with the dreams, and compares new texts after the answer.
  const refresh = async (userId: string): Promise<void> => {
    const details = await store.matchProfiles.get(userId)
    if (!details) return
    const [dreams, stored] = await Promise.all([
      store.dreams.find({
        where: { user_id: userId, visibility: 'public' },
        orderBy: { field: 'created_at', direction: 'desc' },
        limit: MAX_DREAMS,
      }),
      store.matchTraits.find({ where: { user_id: userId } }),
    ])
    const storedOf = new Map(stored.map((traits) => [traits.id, traits]))
    const traits = dreams.map((dream) => {
      const known = storedOf.get(dream.id)
      return known?.updated_at === dream.updated_at ? known : toTraits(dream)
    })
    const kept = new Set(dreams.map(({ id }) => id))
    const changed = traits.filter((item) => storedOf.get(item.id) !== item)
    const gone = stored.filter(({ id }) => !kept.has(id))
    if (changed.length || gone.length) {
      await store.commit([
        ...changed.map((item) => save('matchTraits', item)),
        ...gone.map(({ id }) => remove('matchTraits', id)),
      ])
      await removeStale(userId, changed.map(({ id }) => id))
    }
    if (changed.length || gone.length || details.dreams !== traits.length) await summarize(userId)
    await later(() => compareTexts(userId, traits, dreams))
  }

  return { refresh, refreshLater: (userId: string) => later(() => refresh(userId)) }
}
