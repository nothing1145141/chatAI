import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { cn } from '../../lib/utils'

interface DialogProps {
  open: boolean
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  onClose: () => void
  width?: string
}

export function Dialog({ open, title, description, children, footer, onClose, width = 'max-w-[420px]' }: DialogProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(12,14,18,0.28)] p-6 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={cn(
          'w-full rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-lg)] animate-pop',
          width
        )}
      >
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {description && <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{description}</p>}
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}
