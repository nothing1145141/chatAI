import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'subtle' | 'danger'
type Size = 'sm' | 'md' | 'icon' | 'icon-sm'

const variants: Record<Variant, string> = {
  primary:
    'bg-ink text-inverse hover:opacity-90 border border-transparent shadow-[var(--shadow-sm)]',
  secondary:
    'bg-surface text-ink border border-line hover:bg-surface-hover shadow-[var(--shadow-sm)]',
  ghost: 'bg-transparent text-muted hover:bg-surface-hover hover:text-ink border border-transparent',
  subtle: 'bg-surface-muted text-ink-soft hover:bg-surface-hover border border-transparent',
  danger: 'bg-transparent text-[var(--danger)] border border-line hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]'
}

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] rounded-lg gap-1.5',
  md: 'h-9 px-3.5 text-[13px] rounded-[10px] gap-2',
  icon: 'h-9 w-9 rounded-[10px] justify-center',
  'icon-sm': 'h-8 w-8 rounded-lg justify-center'
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  children?: ReactNode
}

export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        'inline-flex items-center font-medium transition-colors duration-150 outline-none',
        'focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--accent)_35%,transparent)]',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  )
}
