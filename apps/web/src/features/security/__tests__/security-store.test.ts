import { DomainError } from '@dreamer/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '../../../stores/session'
import { showCodes, useSecurityStore, withConfirmation } from '../security-store'

const person = (id: string) => useSession.setState({ user: { id } as never })
const answer = (given: string | null) => useSecurityStore.getState().question!.answer(given)
const tooOld = () => new DomainError('forbidden', '請再確認一次', 'needs_confirmation')

describe('confirmation', () => {
  beforeEach(() => {
    useSession.getState().close()
    person('ann')
  })

  it('asks once and uses the answer again', async () => {
    const change = vi.fn(async (confirmation: string) => confirmation)
    const first = withConfirmation(change)
    answer('one')
    expect(await first).toBe('one')
    expect(await withConfirmation(change)).toBe('one')
    expect(useSecurityStore.getState().question).toBeNull()
  })

  it('asks again when the server finds it too old, and only once', async () => {
    const first = withConfirmation(async () => 'done')
    answer('one')
    await first
    const change = vi.fn().mockRejectedValue(tooOld())
    const second = withConfirmation(change)
    await vi.waitFor(() => expect(useSecurityStore.getState().question).not.toBeNull())
    answer('two')
    await expect(second).rejects.toThrow('請再確認一次')
    expect(change.mock.calls).toEqual([['one'], ['two']])
  })

  it('changes nothing when the person does not confirm', async () => {
    const change = vi.fn()
    const asked = withConfirmation(change)
    answer(null)
    expect(await asked).toBeUndefined()
    expect(change).not.toHaveBeenCalled()
  })

  it('forgets the confirmation, the question and the codes with the account', async () => {
    const first = withConfirmation(async () => 'done')
    answer('one')
    await first
    showCodes(['abcd-efgh-jkmn'])
    person('bob')
    expect(useSecurityStore.getState()).toEqual({ question: null, codes: null })
    const change = vi.fn()
    const asked = withConfirmation(change)
    expect(change).not.toHaveBeenCalled()
    person('ann')
    expect(await asked).toBeUndefined()
  })
})
