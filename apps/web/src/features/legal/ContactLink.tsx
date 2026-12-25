import { operator } from './operator'
import { textLink } from './text'

export const ContactLink = () => (
  <a href={`mailto:${operator.email}`} className={textLink}>
    {operator.email}
  </a>
)
