import { BAKU_BODY, BAKU_LINES, BAKU_SHADOW, BAKU_VIEW } from './baku'

export function BakuMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${BAKU_VIEW.width} ${BAKU_VIEW.height}`}
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={BAKU_SHADOW.join('')} opacity="0.55" />
      {BAKU_BODY.map((path) => (
        <path key={path} d={path} />
      ))}
      <path
        d={BAKU_LINES.join('')}
        fill="none"
        className="stroke-ground-950"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  )
}
