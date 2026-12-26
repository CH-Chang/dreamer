import { OMENS, type Gender, type Likeness, type MatchChat, type OmenKey } from '@dreamer/core'
import type { IconName } from '../../shared/motifs/Icon'

export const genderNames: Record<Gender, string> = {
  female: '女性',
  male: '男性',
  nonbinary: '非二元',
  private: '不透露',
}

export const genderIcons: Record<Gender, IconName> = {
  female: 'female',
  male: 'male',
  nonbinary: 'nonbinary',
  private: 'veiled',
}

export const genderChoice = (value: Gender) => ({ value, label: genderNames[value], icon: genderIcons[value] })

export const likenessNames: Record<Likeness, string> = {
  strong: '你們的夢很像',
  clear: '你們的夢相像',
  some: '你們的夢有些相像',
}

export const omenName = (key: OmenKey) => OMENS[key].name

const opens: Record<1 | 2 | 3, string> = {
  1: '讀到你們最像的夢',
  2: '知道對方常夢見什麼',
  3: '選擇認出彼此',
}

export function progressOf({ stage, exchanges, nextStageAt, wantsReveal, otherWantsReveal }: MatchChat) {
  if (stage < 4) return `再聊 ${nextStageAt! - exchanges} 個來回，就能${opens[stage as 1 | 2 | 3]}`
  if (wantsReveal) return '等對方也想認出你'
  return otherWantsReveal ? '對方想認出你' : '可以認出彼此了'
}
