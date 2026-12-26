import { cutBeast } from './beast-print'
import { Print } from './Print'

export const Beast = ({ dreams, className = '' }: { dreams: number; className?: string }) => (
  <Print name={`beast ${Math.ceil(Math.log2(dreams + 1))}`} cut={(press) => cutBeast(press, dreams)} className={`beast ${className}`} />
)
