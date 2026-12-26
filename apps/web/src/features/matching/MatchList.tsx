import type { MatchChat } from '@dreamer/core'
import { OmenAvatar } from '../../shared/motifs'
import { matchesAddress } from '../messages/addresses'
import { excerptOf } from '../messages/format'
import { MailRow } from '../messages/MailRow'
import { PagedList } from '../social/PagedList'
import { useMatchChats } from './use-matching'

const lineOf = ({ handle, state, last }: MatchChat) => {
  if (handle) return '已認出彼此'
  if (state === 'closed') return '已結束'
  return last ? excerptOf(last) : '打個招呼吧'
}

export const MatchList = ({ active }: { active: string | undefined }) => (
  <PagedList label="匿名聊天" pages={useMatchChats()} empty={null}>
    {(chat) => (
      <li key={chat.code}>
        <MailRow
          to={matchesAddress(chat.code)}
          isActive={chat.code === active}
          seal={<OmenAvatar seed={chat.stranger.seed} name={chat.stranger.alias} size={44} />}
          name={chat.stranger.alias}
          line={lineOf(chat)}
          unread={chat.unread}
          time={chat.updated_at}
        />
      </li>
    )}
  </PagedList>
)
