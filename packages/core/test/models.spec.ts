import { beforeEach, expect, it } from 'vitest'
import { createMemoryCounters } from '../../storage/src/memory'
import { createUsecases, fitChoice, isModelChoice, MODELS, modelsFor, save, type ModelChoice } from '../src'
import { ADMIN, OWNER, rejects, setup, type Fixture } from './setup'

const omni: ModelChoice = {
  model: 'gemini-omni-1.2-flash',
  options: { seconds: '15', resolution: '360p', ratio: '9:16' },
}

let fixture: Fixture
beforeEach(async () => {
  fixture = await setup()
})

it('offers valid defaults for every model', () => {
  for (const { id, kind, defaults } of MODELS) {
    expect(isModelChoice(kind, { model: id, options: defaults }), id).toBe(true)
  }
})

it('starts with the models used so far', async () => {
  const { models } = fixture.app
  expect(await models.list(OWNER)).toEqual({
    text: { model: 'gemini-3.5-flash', options: {} },
    comic: { model: 'gemini-3.1-flash-image', options: { size: '1K', ratio: 'auto' } },
    video: {
      model: 'veo-3.1-fast-generate-001',
      options: { seconds: '8', resolution: '720p', ratio: '16:9', sound: 'on' },
    },
  })
  await rejects(models.list(null), 'unauthenticated')
})

it('narrows the models to those an API key can use', async () => {
  const { app, begin } = fixture
  const video = { model: omni.model, options: { seconds: '8', resolution: '720p', ratio: '16:9' } }
  expect(modelsFor('video', true).map(({ id }) => id)).toEqual([omni.model])
  expect(fitChoice('text', { model: 'gemini-3.5-flash', options: {} }, true).model).toBe('gemini-3.8-flash')
  await rejects(begin({ kind: 'video', mode: 'custom' }), 'invalid')
  expect(await begin({ kind: 'video', mode: 'custom', withKey: true })).toMatchObject({ ...video, mode: 'custom' })
  expect(await begin({ kind: 'video', withKey: true })).toMatchObject({ model: 'veo-3.1-fast-generate-001' })
  expect(await app.models.list(OWNER)).toMatchObject({ video: { model: 'veo-3.1-fast-generate-001' } })
})

it('is changed by admins only', async () => {
  const { models } = fixture.app
  await rejects(models.save(null, 'video', omni), 'unauthenticated')
  await rejects(models.save(OWNER, 'video', omni), 'forbidden')
  expect(await models.save(ADMIN, 'video', omni)).toEqual(omni)
  expect(await models.list(OWNER)).toMatchObject({ video: omni, comic: { model: 'gemini-3.1-flash-image' } })
})

it('is changed by the owner of a personal store', async () => {
  const { store } = fixture
  const { models } = createUsecases({ store, counters: createMemoryCounters(), createId: () => 'x', now: () => new Date(), isPersonal: true })
  await rejects(models.save(null, 'video', omni), 'unauthenticated')
  expect(await models.save(OWNER, 'video', omni)).toEqual(omni)
})

it.each<[string, string, ModelChoice]>([
  ['an unknown kind', 'song', omni],
  ['an unknown model', 'video', { ...omni, model: 'veo-2.0-generate-001' }],
  ['a model of another kind', 'comic', omni],
  ['a value of another model', 'video', { ...omni, options: { ...omni.options, resolution: '4k' } }],
  ['an option of another model', 'video', { ...omni, options: { ...omni.options, sound: 'on' } }],
  ['a missing option', 'video', { ...omni, options: { seconds: '8' } }],
])('refuses %s', async (_, kind, choice) => {
  await rejects(fixture.app.models.save(ADMIN, kind as 'video', choice), 'invalid')
  expect(await fixture.store.settings.count()).toBe(0)
})

it('keeps the shared options when the model changes', () => {
  const { options } = fitChoice('video', { ...omni, model: 'veo-3.1-generate-001' })
  expect(options).toEqual({ seconds: '8', resolution: '720p', ratio: '9:16', sound: 'on' })
})

it('falls back to the default when a stored model has left the catalogue', async () => {
  const { app, store } = fixture
  await store.commit([save('settings', { id: 'text', model: 'gemini-1.0', options: {}, updated_at: '' })])
  expect((await app.models.list(OWNER)).text.model).toBe('gemini-3.5-flash')
})

it('applies to artworks begun afterwards', async () => {
  const { app, begin } = fixture
  const before = await begin({ kind: 'video' })
  await app.models.save(ADMIN, 'video', omni)
  expect(await begin({ kind: 'video' })).toMatchObject(omni)
  await app.artworks.claim(OWNER, before.id)
  await app.artworks.setSystemOperation(OWNER, before.id, 'operations/1')
  expect(await app.artworks.getOperation(OWNER, before.id)).toMatchObject({ model: 'veo-3.1-fast-generate-001' })
})
