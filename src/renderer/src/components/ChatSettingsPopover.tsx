import { useState } from 'react'
import { ArrowUpRight, ChevronDown, Settings2 } from 'lucide-react'
import type { ThinkingDepth } from '@shared/types'
import { useAppStore } from '../store'
import { cn } from '../lib/utils'
import { supportsThinking } from '../lib/models'
import { Menu } from './ui/Menu'
import { Switch } from './ui/Switch'

const DEPTHS: { value: ThinkingDepth; label: string }[] = [
  { value: 'off', label: '关闭' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' }
]

/** 输入框旁的聊天参数面板：思考深度（默认折叠）、温度、输出长度 */
export function ChatSettingsPopover({ modelId }: { modelId: string | null }) {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const setView = useAppStore((state) => state.setView)
  const [thinkingOpen, setThinkingOpen] = useState(false)

  const model = settings.models.find((item) => item.id === modelId) ?? null
  const thinkingSupported = model ? supportsThinking(model.model) : false
  const depthLabel = DEPTHS.find((item) => item.value === settings.thinkingDepth)?.label ?? '关闭'

  return (
    <Menu
      side="top"
      align="start"
      panelClassName="w-[292px] p-3"
      trigger={
        <button
          type="button"
          title="聊天参数"
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink-soft transition-colors',
            'hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--accent)_30%,transparent)] outline-none'
          )}
        >
          <Settings2 className="h-[15px] w-[15px]" strokeWidth={1.8} />
          参数
        </button>
      }
    >
      {() => (
        <div className="space-y-3.5">
          <div>
            <button
              type="button"
              onClick={() => setThinkingOpen((value) => !value)}
              className="flex w-full items-center justify-between text-[12px]"
            >
              <span className="text-ink">思考深度</span>
              <span className="flex items-center gap-1 text-faint">
                {settings.thinkingDepth === 'off' ? '关闭' : depthLabel}
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform duration-150', thinkingOpen && 'rotate-180')}
                />
              </span>
            </button>

            {thinkingOpen && (
              <div className="mt-2 animate-pop">
                <div className="flex gap-1 rounded-lg border border-line p-0.5">
                  {DEPTHS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => updateSettings({ thinkingDepth: item.value })}
                      className={cn(
                        'flex-1 rounded-md py-1 text-[11.5px] transition-colors',
                        settings.thinkingDepth === item.value
                          ? 'bg-surface-active font-medium text-ink'
                          : 'text-muted hover:text-ink'
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">
                  {thinkingSupported
                    ? '当前模型支持推理强度参数，越高越深入。'
                    : '当前模型可能不支持该参数，不生效时会被接口忽略。'}
                </p>
              </div>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[12px]">
              <span className="text-ink">温度</span>
              <span className="text-faint">{settings.temperature.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={settings.temperature}
              onChange={(event) => updateSettings({ temperature: Number(event.target.value) })}
              className="w-full accent-[var(--ink)]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="text-ink">限制最大输出</span>
              <Switch
                checked={settings.maxTokens !== null}
                onChange={(value) => updateSettings({ maxTokens: value ? 4096 : null })}
              />
            </div>
            {settings.maxTokens !== null ? (
              <input
                type="number"
                min={256}
                step={256}
                value={settings.maxTokens}
                onChange={(event) => updateSettings({ maxTokens: Number(event.target.value) || 4096 })}
                className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12.5px] outline-none focus:border-line-strong"
              />
            ) : (
              <p className="text-[10.5px] text-faint">当前不限制输出长度，由模型自行决定。</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setView('settings')}
            className="flex w-full items-center justify-between rounded-lg border border-line px-2.5 py-2 text-[12px] text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink"
          >
            完整聊天设置
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </Menu>
  )
}
