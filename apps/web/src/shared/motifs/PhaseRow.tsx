import { Moon } from './Moon'

export const PhaseRow = () => (
  <span className="phase-row" aria-hidden="true">
    {[0.2, 0.5, 1, 0.5, 0.2].map((fill, i) => (
      <Moon key={i} fill={fill} size={9} />
    ))}
  </span>
)
