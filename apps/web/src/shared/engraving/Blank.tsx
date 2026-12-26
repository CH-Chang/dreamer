import { blankFade, cutBlank } from './emblems'
import { Print } from './Print'

export const Blank = ({ className = '' }: { className?: string }) => (
  <Print name="blank" cut={cutBlank} size={[160, 132]} fade={blankFade} className={`blank ${className}`} />
)
