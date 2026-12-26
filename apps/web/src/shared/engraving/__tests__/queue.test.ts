import { expect, it, vi } from 'vitest'
import type { Work } from '../press'
import { draw } from '../queue'

function* broken(): Work {
  yield
  throw new Error('No ink')
}

function* whole(): Work<string> {
  yield
  return 'printed'
}

it('drops a job that fails, reports it once and draws the next', async () => {
  const report = vi.fn()
  vi.stubGlobal('reportError', report)
  const failed = vi.fn()
  draw(broken(), failed)
  expect(await new Promise((done) => draw(whole(), done))).toBe('printed')
  expect(failed).not.toHaveBeenCalled()
  expect(report).toHaveBeenCalledOnce()
  vi.unstubAllGlobals()
})

it('leaves out a job that was called off', async () => {
  const done = vi.fn()
  draw(whole(), done)()
  await new Promise((next) => draw(whole(), next))
  expect(done).not.toHaveBeenCalled()
})
