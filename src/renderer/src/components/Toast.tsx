import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { useAppStore } from '../store'

export function Toast() {
  const toast = useAppStore((state) => state.toast)
  if (!toast) return null

  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-pop">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[12.5px] text-ink shadow-[var(--shadow-lg)]">
        {toast.kind === 'error' ? (
          <AlertCircle className="h-4 w-4 text-[var(--danger)]" strokeWidth={1.8} />
        ) : (
          <CheckCircle2 className="h-4 w-4 text-ink-soft" strokeWidth={1.8} />
        )}
        {toast.message}
      </div>
    </div>
  )
}
