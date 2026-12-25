interface SpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg'
  variant?: 'light' | 'dark' | 'gray' | 'current'
  className?: string
}

const sizeMap = {
  xs: 'h-3 w-3',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-8 w-8',
}

const variantMap = {
  light: 'text-accent-bright',
  dark: 'text-on-accent',
  gray: 'text-calm',
  current: '',
}

export function Spinner({ size = 'sm', variant = 'light', className = '' }: SpinnerProps) {
  return (
    <svg
      className={`animate-spin shrink-0 ${sizeMap[size]} ${variantMap[variant]} ${className}`}
      viewBox="0 0 16 16"
      fill="none"
      role="status"
      aria-label="載入中"
    >
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      <path d="M8 1.5a6.5 6.5 0 1 1-6.1 8.7A5.2 5.2 0 1 0 8 1.5Z" fill="currentColor" />
    </svg>
  )
}
