interface DreamPulseProps {
  color?: string
  className?: string
  text?: string
}

const DELAYS = ['0s', '-1.1s', '-0.7s']

export function DreamPulse({ color = 'bg-accent', className = '', text }: DreamPulseProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div className="inline-flex items-center gap-1.5" aria-hidden="true">
        {DELAYS.map((animationDelay) => (
          <span
            key={animationDelay}
            className={`pulse-dot h-1.5 w-1.5 rounded-full ${color}`}
            style={{ animationDelay }}
          />
        ))}
      </div>
      {text && <span className="text-sm text-fore-dim">{text}</span>}
    </div>
  )
}
