import { useMemo, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import type { ModelEntry, Provider } from '@shared/types'
import { Menu } from './ui/Menu'
import { cn } from '../lib/utils'

interface Props {
  models: ModelEntry[]
  providers: Provider[]
  value: string | null
  onChange: (id: string) => void
  disabled?: boolean
  align?: 'start' | 'end'
  className?: string
}

export function ModelSelector({ models, providers, value, onChange, disabled, align = 'start', className }: Props) {
  const [query, setQuery] = useState('')
  const selected = models.find((model) => model.id === value)

  const groups = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const filtered = models.filter((model) => {
      if (!keyword) return true
      const provider = providers.find((item) => item.id === model.providerId)
      return (
        model.label.toLowerCase().includes(keyword) ||
        model.model.toLowerCase().includes(keyword) ||
        (provider?.name ?? '').toLowerCase().includes(keyword)
      )
    })
    return providers
      .filter((provider) => provider.enabled !== false)
      .map((provider) => ({
        provider,
        items: filtered.filter((model) => model.providerId === provider.id)
      }))
      .filter((group) => group.items.length > 0)
  }, [models, providers, query])

  return (
    <Menu
      align={align}
      side="top"
      className={className}
      panelClassName="w-[330px] p-0"
      trigger={
        <button
          type="button"
          disabled={disabled}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-lg border border-transparent px-2.5 text-[12.5px] font-medium text-ink-soft transition-colors',
            'hover:border-line hover:bg-surface-hover disabled:opacity-40',
            'focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--accent)_30%,transparent)] outline-none'
          )}
        >
          <span className="max-w-[150px] truncate">{selected?.label ?? '选择模型'}</span>
          <ChevronDown className="h-3.5 w-3.5 text-faint" />
        </button>
      }
    >
      {(close) => (
        <div>
          <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
            <Search className="h-3.5 w-3.5 text-faint" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索模型"
              className="w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-faint"
            />
          </div>
          <div className="max-h-[320px] overflow-y-auto p-1.5">
            {groups.length === 0 && (
              <div className="px-2.5 py-6 text-center text-[12.5px] text-faint">没有匹配的模型</div>
            )}
            {groups.map((group) => (
              <div key={group.provider.id} className="mb-1">
                <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wide text-faint">
                  {group.provider.name}
                </div>
                {group.items.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => {
                      onChange(model.id)
                      close()
                    }}
                    className={cn(
                      'flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                      model.id === value ? 'bg-surface-muted' : 'hover:bg-surface-hover'
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-medium text-ink">{model.label}</span>
                        {model.capability === 'vision' && (
                          <span className="rounded border border-line px-1 text-[10px] text-faint">视觉</span>
                        )}
                        {model.capability === 'image' && (
                          <span className="rounded border border-line px-1 text-[10px] text-faint">生图</span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                        {model.description || model.model}
                      </span>
                    </span>
                    {model.id === value && <Check className="mt-0.5 h-3.5 w-3.5 text-ink" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </Menu>
  )
}
