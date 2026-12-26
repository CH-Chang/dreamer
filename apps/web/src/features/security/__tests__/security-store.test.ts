import { DomainError } from '@dreamer/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '../../../stores/session'
import { RequestError } from '../../../shared/errors'
import { expectCodes, forgetCodes, showCodes, useSecurityStore, withConfirmation } from '../security-store'

const person = (id: string) => useSession.setState({ user: { id } as never })
const answer = (given: string | null) => useSecurityStore.getState().question!.answer(given)
const tooOld = () => new DomainError('forbidden', '請再確認一次', 'needs_confirmation')

describe('confirmation', () => {
  beforeEach(() => {
    useSession.getState().close()
    sessionStorage.clear()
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
    expect(useSecurityStore.getState()).toEqual({ question: null, codes: null, unseen: false })
    const change = vi.fn()
    const asked = withConfirmation(change)
    expect(change).not.toHaveBeenCalled()
    person('ann')
    expect(await asked).toBeUndefined()
  })
})

describe('codes that were not seen', () => {
  const lost = async () => Promise.reject(new RequestError(0, '無法連線'))
  const again = () => {
    useSession.getState().close()
    person('ann')
    return useSecurityStore.getState().unseen
  }

  beforeEach(() => {
    useSession.getState().close()
    sessionStorage.clear()
    person('ann')
  })

  it('are remembered after a lost answer, for this person only', async () => {
    await expect(expectCodes(lost)).rejects.toThrow('無法連線')
    expect(useSecurityStore.getState().unseen).toBe(true)
    person('bob')
    expect(useSecurityStore.getState().unseen).toBe(false)
    person('ann')
    expect(useSecurityStore.getState().unseen).toBe(true)
  })

  it('stay unseen through a refusal, and are done once saved', async () => {
    await expectCodes(lost).catch(() => undefined)
    await expect(expectCodes(() => Promise.reject(tooOld()))).rejects.toThrow()
    expect(again()).toBe(true)
    await expectCodes(async () => ({ recoveryCodes: ['abcd-efgh-jkmn'] }))
    expect(again()).toBe(true)
    forgetCodes()
    expect(again()).toBe(false)
  })

  it('do not need the storage of the browser', async () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(() => forgetCodes()).not.toThrow()
    const answer = { recoveryCodes: ['a'] }
    expect(await expectCodes(async () => answer)).toBe(answer)
    blocked.mockRestore()
  })

  it('are none when the server refuses or makes none', async () => {
    await expectCodes(() => Promise.reject(tooOld())).catch(() => undefined)
    expect(again()).toBe(false)
    await expectCodes(async () => ({ recoveryCodes: null }))
    expect(again()).toBe(false)
  })
})
