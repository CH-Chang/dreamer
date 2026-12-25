import { expect, it } from 'vitest'
import { createGateway, createLocalGateway } from '../src'
import { OTHER, OWNER, rejects, setup } from './setup'

it('forwards group, method and arguments', async () => {
  const gateway = createGateway(async (...call) => call)
  expect(await gateway.dreams.listMonth(2026, 8)).toEqual(['dreams', 'listMonth', [2026, 8]])
})

it('binds local calls to its viewer', async () => {
  const { app, secret } = await setup()
  expect(await createLocalGateway(app, OWNER).dreams.get(secret.id)).toMatchObject(secret)
  await rejects(createLocalGateway(app, OTHER).dreams.get(secret.id), 'not-found')
  await rejects(createLocalGateway(app, null).dreams.listAll(), 'unauthenticated')
})
