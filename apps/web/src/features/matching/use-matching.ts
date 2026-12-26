import type { MatchChat, MatchDay, MatchProfile, MatchProfileInput, Stranger } from '@dreamer/core'
import { useEffect } from 'react'
import { changeResource, refreshResources, setResource, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { refreshUnread, rememberChat } from '../../stores/messages'
import { gateway } from '../../stores/session'
import { usePages } from '../social/use-pages'

const PROFILE = 'matching/profile'
const TODAY = 'matching/today'
const CHATS = 'matching/chats'

export const useMatchProfile = () => useResource<MatchProfile | null>(PROFILE, () => gateway().matching.profile())

export const useMatchChats = () => usePages<MatchChat>(CHATS, (cursor) => gateway().matching.chats(cursor))

export async function saveMatchProfile(input: MatchProfileInput) {
  setResource(PROFILE, await gateway().matching.join(input))
  refreshResources(TODAY)
}

export async function leaveMatching() {
  await gateway().matching.leave()
  setResource(PROFILE, null)
  refreshResources(TODAY)
  void refreshUnread()
}

export function useMatchDay() {
  const day = useResource<MatchDay>(TODAY, () => gateway().matching.today())
  const { data, reload } = day
  const nextAt = data?.nextAt

  useEffect(() => {
    if (!nextAt) return
    const renewal = setTimeout(reload, Math.max(1000, Date.parse(nextAt) - Date.now() + 1000))
    return () => clearTimeout(renewal)
  }, [nextAt, reload])

  return day
}

const without = (code: string) => (day: MatchDay): MatchDay => ({
  ...day,
  suggestions: day.suggestions.filter((stranger) => stranger.code !== code),
  invitations: day.invitations.filter((stranger) => stranger.code !== code),
})

export function useStranger({ code }: Stranger, onChat: (code: string) => void, onInvited: () => void) {
  const begin = (chat: MatchChat) => {
    changeResource(TODAY, without(code))
    rememberChat(chat)
    onChat(chat.code)
  }
  const forget = () => {
    changeResource(TODAY, without(code))
    void refreshUnread()
  }

  return {
    invite: useAction(async () => {
      const chat = await gateway().matching.invite(code)
      if (chat) return begin(chat)
      changeResource<MatchDay>(TODAY, (day) => ({
        ...day,
        suggestions: day.suggestions.map((item) => (item.code === code ? { ...item, state: 'invited' } : item)),
      }))
      onInvited()
    }),
    skip: useAction(async () => {
      await gateway().matching.skip(code)
      forget()
    }),
    accept: useAction(async () => begin(await gateway().matching.accept(code))),
    decline: useAction(async () => {
      await gateway().matching.decline(code)
      forget()
    }),
  }
}

export const setReveal = async (code: string, wants: boolean) =>
  rememberChat(await gateway().matching.setReveal(code, wants))
