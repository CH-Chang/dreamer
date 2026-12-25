import { Icon } from '../../shared/motifs'
import { DreamLink } from '../../shared/ui/motion'

export const BackToMe = () => (
  <DreamLink to="/me" variant="quiet" icon={<Icon name="back" />} className="-ml-2.5 justify-self-start">
    回我的
  </DreamLink>
)
