import { useResource } from '../../shared/resource'
import { gateway } from '../../stores/session'

export const personAddress = (handle: string) => `/@${handle}`

export function usePerson(handle: string) {
  const { data: person, error, reload } = useResource(`author/${handle}`, () => gateway().users.author(handle))
  return { person, error: person === undefined ? error : null, reload }
}
