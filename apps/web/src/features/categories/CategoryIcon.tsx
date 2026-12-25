import { Sigil } from '../../shared/motifs'

export const categoryIcons = [
  { key: 'moon', label: '月亮', path: 'M16 4a8.5 8.5 0 1 0 4 12a7 7 0 0 1 -4 -12' },
  { key: 'star', label: '星辰', path: 'M12 3l2 6.5l6.5 2l-6.5 2l-2 6.5l-2 -6.5l-6.5 -2l6.5 -2Z' },
  { key: 'cloud', label: '雲霧', path: 'M6.5 18h11a4 4 0 0 0 .5 -7.9A5.5 5.5 0 0 0 7.2 8.8A3.8 3.8 0 0 0 6.5 18Z' },
  { key: 'wave', label: '潮汐', path: 'M3 10q3 -3 6 0t6 0t6 0M3 15q3 -3 6 0t6 0t6 0' },
  { key: 'eye', label: '凝視', path: 'M3 12q4 -6 9 -6t9 6q-4 6 -9 6t-9 -6M12 9a3 3 0 1 0 .1 0' },
  { key: 'feather', label: '羽翼', path: 'M19 5c-4.5 .5 -9 3.5 -12 8.5L5 19l5.5 -2c5 -3 8 -7.5 8.5 -12ZM5 19l9 -9' },
  { key: 'key', label: '鑰匙', path: 'M8.5 11a4 4 0 1 1 0 .1M12.5 11h8.5M18 11v3.5M15 11v2.5' },
  { key: 'flame', label: '微火', path: 'M12 3q5 5.5 5 10a5 5 0 0 1 -10 0q0 -3 2 -6q0 2.5 2 3q0 -3.5 1 -7Z' },
  { key: 'door', label: '門扉', path: 'M6 20V6a6 6 0 0 1 12 0v14M4 20h16M14.5 13v1' },
  { key: 'mountain', label: '山嶺', path: 'M3 19l6.5 -11l4.5 7l2.5 -4l4.5 8Z' },
  { key: 'leaf', label: '枝葉', path: 'M6 19c0 -7 5 -13 13 -13c0 8 -6 13 -13 13ZM6 19l8 -8' },
  { key: 'hourglass', label: '沙漏', path: 'M7 4h10M7 20h10M8 4v3q0 3.5 4 5q-4 1.5 -4 5v3M16 4v3q0 3.5 -4 5q4 1.5 4 5v3' },
  { key: 'compass', label: '羅盤', path: 'M12 3.5a8.5 8.5 0 1 0 .1 0M15.5 8.5l-2 5l-5 2l2 -5Z' },
  { key: 'spiral', label: '漩渦', path: 'M12 12a2 2 0 1 1 2 2a4.5 4.5 0 1 1 3.5 -6a7 7 0 1 1 -11 7' },
  { key: 'heart', label: '心緒', path: 'M12 20s-7.5 -4.8 -7.5 -10a4.3 4.3 0 0 1 7.5 -2.8A4.3 4.3 0 0 1 19.5 10c0 5.2 -7.5 10 -7.5 10Z' },
  { key: 'sun', label: '晨曦', path: 'M12 8a4 4 0 1 0 .1 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4' },
] as const

const iconPaths = new Map<string, string>(categoryIcons.map(({ key, path }) => [key, path]))

export function CategoryIcon({ icon, name, className = '' }: { icon?: string; name: string; className?: string }) {
  if (!icon) return <Sigil seed={name} className={className} />
  const path = iconPaths.get(icon)
  if (!path) return <span className={className}>{icon}</span>
  return (
    <svg className={`sigil ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}
