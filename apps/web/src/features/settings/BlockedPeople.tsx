import { gateway } from '../../stores/session'
import { PeopleList } from '../social/PeopleList'
import { usePages } from '../social/use-pages'
import { SettingsSection } from './SettingsSection'

export function BlockedPeople() {
  const pages = usePages('social/blocked', (cursor) => gateway().social.blocked(cursor))

  return (
    <SettingsSection title="封鎖名單">
      <p className="text-sm text-fore-dim">你們看不到彼此的夢和留言，也不能互相關注或傳訊息。在夢友封鎖的人只是不會再遇見。</p>
      <PeopleList label="封鎖名單" pages={pages} empty={<p className="text-fore-dim">沒有封鎖任何人</p>} />
    </SettingsSection>
  )
}
