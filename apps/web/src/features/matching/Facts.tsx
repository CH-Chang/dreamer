import { REGIONS, type Stranger } from '@dreamer/core'
import { Icon } from '../../shared/motifs'
import { genderIcons, genderNames } from './names'

export const Facts = ({ stranger: { ageBand, region, gender } }: { stranger: Stranger }) => (
  <>
    {[ageBand, region && REGIONS[region]].filter(Boolean).join('，')}
    {gender && (
      <>
        ，<Icon name={genderIcons[gender]} />
        {genderNames[gender]}
      </>
    )}
  </>
)
