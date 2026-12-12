import { useState } from 'react'
import {
  ArrowLeft,
  Bot,
  Check,
  Database,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  Sliders,
  Trash2
} from 'lucide-react'
import type { ModelCapability, ModelEntry, Provider, ProviderKind, Settings } from '@shared/types'
import type { SearchHit } from '@shared/api'
import { api } from '../lib/bridge'
import { useAppStore } from '../store'
import { inferCapability, inferContextWindow } from '../lib/models'
import { cn, uid } from '../lib/utils'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Switch } from './ui/Switch'

type Tab = 'general' | 'models' | 'chat' | 'data' | 'about'

const TABS: { key: Tab; label: string; icon: typeof Sliders }[] = [
  { key: 'general', label: '通用', icon: Sliders },
  { key: 'models', label: '模型管理', icon: Bot },
  { key: 'chat', label: '聊天', icon: MessageSquare },
  { key: 'data', label: '数据', icon: Database },
  { key: 'about', label: '关于', icon: Info }
]

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 text-[12px] leading-relaxed text-muted">{description}</p>}
      <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">{children}</div>
    </section>
  )
}

function Row({
  label,
  hint,
  children,
  stacked
}: {
  label: string
  hint?: string
  children: React.ReactNode
  stacked?: boolean
}) {
  return (
    <div
      className={cn(
        'flex gap-4 border-b border-line px-4 py-3 last:border-b-0',
        stacked ? 'flex-col' : 'items-center justify-between'
      )}
    >
      <div className="min-w-0">
        <div className="text-[13px] text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{hint}</div>}
      </div>
      <div className={cn(stacked ? 'w-full' : 'shrink-0')}>{children}</div>
    </div>
  )
}

const inputClass =
  'w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-line-strong'

const CAPABILITIES: { value: ModelCapability; label: string }[] = [
  { value: 'chat', label: '对话' },
  { value: 'vision', label: '视觉' },
  { value: 'image', label: '生图' },
  { value: 'tts', label: '语音' }
]

export function SettingsPage() {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const setView = useAppStore((state) => state.setView)
  const notify = useAppStore((state) => state.notify)
  const exportBackup = useAppStore((state) => state.exportBackup)
  const importBackup = useAppStore((state) => state.importBackup)
  const clearAll = useAppStore((state) => state.clearAll)

  const [tab, setTab] = useState<Tab>('general')
  const [testingId, setTestingId] = useState<string | null>(null)
  const [fetched, setFetched] = useState<Record<string, string[]>>({})
  const [searchResult, setSearchResult] = useState<{ ok: boolean; message: string; hits: SearchHit[] } | null>(null)
  const [searchQuery, setSearchQuery] = useState('今天有什么科技新闻')
  const [testingSearch, setTestingSearch] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [newModel, setNewModel] = useState({
    label: '',
    model: '',
    providerId: '',
    capability: 'chat' as ModelCapability,
    contextWindow: ''
  })
  const [newProvider, setNewProvider] = useState({
    name: '',
    kind: 'openai' as ProviderKind,
    baseUrl: '',
    apiKey: ''
  })

  const patch = (partial: Partial<Settings>): void => updateSettings(partial)

  const activeProviderId = settings.providers.some((item) => item.id === newModel.providerId)
    ? newModel.providerId
    : (settings.providers[0]?.id ?? '')

  const addProvider = (): void => {
    const name = newProvider.name.trim()
    const baseUrl = newProvider.baseUrl.trim()
    if (!name || !baseUrl) {
      notify('请填写供应商名称与 Base URL', 'error')
      return
    }
    const provider: Provider = {
      id: uid('p_'),
      name,
      kind: newProvider.kind,
      baseUrl,
      apiKey: newProvider.apiKey.trim()
    }
    const nextProviders = [...settings.providers, provider]
    patch({ providers: nextProviders })
    setNewProvider({ name: '', kind: 'openai', baseUrl: '', apiKey: '' })

    if (!provider.apiKey) {
      notify(`已添加 ${name}，填写 API Key 后可自动拉取模型列表`)
      return
    }
    notify(`已添加 ${name}，正在拉取模型列表…`)
    void (async () => {
      try {
        await api.settings.save({ ...settings, providers: nextProviders })
        const result = await api.models.list(provider.id)
        if (result.models?.length) {
          setFetched((prev) => ({ ...prev, [provider.id]: result.models as string[] }))
          notify(`已获取 ${result.models.length} 个可用模型`)
        } else if (result.error) {
          notify(result.error, 'error')
        }
      } catch (error: any) {
        notify(String(error?.message ?? error), 'error')
      }
    })()
  }

  const removeProvider = (id: string): void => {
    const models = settings.models.filter((model) => model.providerId !== id)
    patch({
      providers: settings.providers.filter((provider) => provider.id !== id),
      models,
      defaultTextModelId: models.some((model) => model.id === settings.defaultTextModelId)
        ? settings.defaultTextModelId
        : null,
      defaultImageModelId: models.some((model) => model.id === settings.defaultImageModelId)
        ? settings.defaultImageModelId
        : null,
      defaultVoiceModelId: models.some((model) => model.id === settings.defaultVoiceModelId)
        ? settings.defaultVoiceModelId
        : null
    })
  }

  const updateProvider = (id: string, partial: Partial<Provider>): void => {
    patch({ providers: settings.providers.map((item) => (item.id === id ? { ...item, ...partial } : item)) })
  }

  const updateModel = (id: string, partial: Partial<ModelEntry>): void => {
    patch({ models: settings.models.map((item) => (item.id === id ? { ...item, ...partial } : item)) })
  }

  const testProvider = async (provider: Provider): Promise<void> => {
    setTestingId(provider.id)
    try {
      const result = await api.models.list(provider.id)
      if (result.error) {
        notify(result.error, 'error')
        return
      }
      const models = result.models ?? []
      setFetched((prev) => ({ ...prev, [provider.id]: models }))
      notify(models.length > 0 ? `连接成功，获取到 ${models.length} 个模型` : '连接成功，但模型列表为空')
    } catch (error: any) {
      notify(String(error?.message ?? error), 'error')
    } finally {
      setTestingId(null)
    }
  }

  const runSearchTest = async (): Promise<void> => {
    setTestingSearch(true)
    try {
      const result = await api.tools.test(searchQuery.trim())
      setSearchResult(result)
    } finally {
      setTestingSearch(false)
    }
  }

  const addModel = (): void => {
    if (!newModel.model.trim() || !activeProviderId) {
      notify('请填写模型 ID 并选择供应商', 'error')
      return
    }
    const entry: ModelEntry = {
      id: uid('m_'),
      label: newModel.label.trim() || newModel.model.trim(),
      model: newModel.model.trim(),
      providerId: activeProviderId,
      capability: newModel.capability,
      contextWindow: newModel.contextWindow ? Number(newModel.contextWindow) : undefined
    }
    patch({ models: [...settings.models, entry] })
    setNewModel({ ...newModel, label: '', model: '', contextWindow: '' })
  }

  return (
    <div className="flex h-full flex-1 flex-col bg-canvas">
      <header className="flex h-[56px] shrink-0 items-center gap-2 border-b border-line px-5">
        <Button variant="ghost" size="icon-sm" onClick={() => setView('chat')} title="返回对话">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
        </Button>
        <h1 className="text-[13.5px] font-medium text-ink">设置</h1>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="w-[200px] shrink-0 border-r border-line bg-surface px-2 py-3">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'mb-0.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] transition-colors',
                tab === item.key
                  ? 'bg-surface-active font-medium text-ink'
                  : 'text-ink-soft hover:bg-surface-hover'
              )}
            >
              <item.icon className="h-3.5 w-3.5" strokeWidth={1.8} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6">
          <div className="mx-auto max-w-[680px]">
            {tab === 'general' && (
              <>
                <Section title="外观" description="浅色主题为默认外观，深色主题适合夜间使用。">
                  <Row label="主题">
                    <div className="flex gap-1 rounded-lg border border-line p-0.5">
                      {[
                        { value: 'light', label: '浅色' },
                        { value: 'dark', label: '深色' },
                        { value: 'system', label: '跟随系统' }
                      ].map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => patch({ theme: item.value as Settings['theme'] })}
                          className={cn(
                            'rounded-md px-3 py-1.5 text-[12px] transition-colors',
                            settings.theme === item.value
                              ? 'bg-surface-active font-medium text-ink'
                              : 'text-muted hover:text-ink'
                          )}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </Row>
                  <Row label="界面缩放">
                    <div className="flex gap-1 rounded-lg border border-line p-0.5">
                      {[0.9, 1, 1.1].map((zoom) => (
                        <button
                          key={zoom}
                          type="button"
                          onClick={() => patch({ zoom })}
                          className={cn(
                            'rounded-md px-3 py-1.5 text-[12px] transition-colors',
                            settings.zoom === zoom
                              ? 'bg-surface-active font-medium text-ink'
                              : 'text-muted hover:text-ink'
                          )}
                        >
                          {Math.round(zoom * 100)}%
                        </button>
                      ))}
                    </div>
                  </Row>
                  <Row label="语言">
                    <select
                      value={settings.language}
                      onChange={(event) => patch({ language: event.target.value as Settings['language'] })}
                      className={cn(inputClass, 'w-[160px]')}
                    >
                      <option value="zh">简体中文</option>
                      <option value="en">English</option>
                    </select>
                  </Row>
                </Section>

                <Section title="启动" description="控制应用启动时的默认行为。">
                  <Row label="默认开启联网搜索" hint="新对话将默认允许模型调用搜索工具。">
                    <Switch
                      checked={settings.webSearchEnabled}
                      onChange={(value) => patch({ webSearchEnabled: value })}
                    />
                  </Row>
                  <Row label="流式输出" hint="逐字返回结果，体验更流畅。">
                    <Switch checked={settings.streaming} onChange={(value) => patch({ streaming: value })} />
                  </Row>
                </Section>
              </>
            )}

            {tab === 'models' && (
              <>
                <Section
                  title="供应商"
                  description="不预置任何供应商。填写名称、类型、Base URL 与 API Key 即可接入任意 OpenAI 兼容服务或 Anthropic。密钥只保存在本机。"
                >
                  {settings.providers.length === 0 && (
                    <div className="px-4 py-7 text-center text-[12px] text-faint">
                      还没有供应商，在下方添加第一个
                    </div>
                  )}
                  {settings.providers.map((provider) => (
                    <div key={provider.id} className="border-b border-line px-4 py-3.5 last:border-b-0">
                      <div className="mb-2 flex items-center gap-2">
                        <input
                          value={provider.name}
                          onChange={(event) => updateProvider(provider.id, { name: event.target.value })}
                          placeholder="供应商名称"
                          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[13px] font-medium text-ink outline-none hover:border-line focus:border-line-strong"
                        />
                        <select
                          value={provider.kind}
                          onChange={(event) =>
                            updateProvider(provider.id, { kind: event.target.value as ProviderKind })
                          }
                          className="rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] text-muted outline-none"
                        >
                          <option value="openai">OpenAI 兼容</option>
                          <option value="anthropic">Anthropic</option>
                        </select>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={testingId === provider.id}
                          onClick={() => void testProvider(provider)}
                        >
                          {testingId === provider.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          测试连接
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="删除供应商"
                          onClick={() => removeProvider(provider.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          value={provider.baseUrl}
                          onChange={(event) => updateProvider(provider.id, { baseUrl: event.target.value })}
                          placeholder="Base URL，例如 https://api.openai.com/v1"
                          className={inputClass}
                        />
                        <input
                          type="password"
                          value={provider.apiKey}
                          onChange={(event) => updateProvider(provider.id, { apiKey: event.target.value })}
                          placeholder="API Key"
                          className={inputClass}
                        />
                      </div>
                      {(fetched[provider.id]?.length ?? 0) > 0 && (
                        <div className="mt-2 flex max-h-[92px] flex-wrap gap-1.5 overflow-y-auto">
                          {fetched[provider.id].slice(0, 60).map((model) => (
                            <button
                              key={model}
                              type="button"
                              onClick={() =>
                                patch({
                                  models: [
                                    ...settings.models,
                                    {
                                      id: uid('m_'),
                                      label: model,
                                      model,
                                      providerId: provider.id,
                                      capability: inferCapability(model),
                                      contextWindow: inferContextWindow(model)
                                    }
                                  ]
                                })
                              }
                              className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted transition-colors hover:bg-surface-hover hover:text-ink"
                            >
                              {model}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center gap-2 bg-surface-muted/50 px-4 py-3">
                    <input
                      value={newProvider.name}
                      onChange={(event) => setNewProvider({ ...newProvider, name: event.target.value })}
                      placeholder="供应商名称，如 DeepSeek"
                      className={cn(inputClass, 'w-[150px] bg-surface')}
                    />
                    <select
                      value={newProvider.kind}
                      onChange={(event) =>
                        setNewProvider({ ...newProvider, kind: event.target.value as ProviderKind })
                      }
                      className={cn(inputClass, 'w-[124px] bg-surface')}
                    >
                      <option value="openai">OpenAI 兼容</option>
                      <option value="anthropic">Anthropic</option>
                    </select>
                    <input
                      value={newProvider.baseUrl}
                      onChange={(event) => setNewProvider({ ...newProvider, baseUrl: event.target.value })}
                      placeholder="Base URL"
                      className={cn(inputClass, 'min-w-[180px] flex-1 bg-surface')}
                    />
                    <input
                      type="password"
                      value={newProvider.apiKey}
                      onChange={(event) => setNewProvider({ ...newProvider, apiKey: event.target.value })}
                      placeholder="API Key"
                      className={cn(inputClass, 'w-[160px] bg-surface')}
                    />
                    <Button variant="secondary" onClick={addProvider}>
                      <Plus className="h-3.5 w-3.5" />
                      添加供应商
                    </Button>
                  </div>
                </Section>

                <Section title="模型" description="每个模型绑定一个供应商，标注用途与上下文窗口长度。">
                  {settings.providers.length === 0 && (
                    <div className="px-4 py-7 text-center text-[12px] text-faint">请先添加供应商</div>
                  )}
                  {settings.models.length === 0 && settings.providers.length > 0 && (
                    <div className="px-4 py-7 text-center text-[12px] text-faint">还没有模型，在下方添加</div>
                  )}
                  {settings.models.map((model) => (
                    <div
                      key={model.id}
                      className="grid grid-cols-[1fr_112px_1fr_84px_76px_32px] items-center gap-2 border-b border-line px-4 py-2.5 last:border-b-0"
                    >
                      <input
                        value={model.label}
                        onChange={(event) => updateModel(model.id, { label: event.target.value })}
                        className={inputClass}
                      />
                      <select
                        value={model.providerId}
                        onChange={(event) => updateModel(model.id, { providerId: event.target.value })}
                        className={inputClass}
                      >
                        {settings.providers.map((provider) => (
                          <option key={provider.id} value={provider.id}>
                            {provider.name}
                          </option>
                        ))}
                      </select>
                      <input
                        value={model.model}
                        onChange={(event) => updateModel(model.id, { model: event.target.value })}
                        className={inputClass}
                      />
                      <select
                        value={model.capability}
                        onChange={(event) =>
                          updateModel(model.id, { capability: event.target.value as ModelCapability })
                        }
                        className={inputClass}
                      >
                        {CAPABILITIES.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={model.contextWindow ?? ''}
                        placeholder="最大"
                        title="上下文窗口（tokens），留空表示不限制"
                        onChange={(event) =>
                          updateModel(model.id, {
                            contextWindow: event.target.value ? Number(event.target.value) : undefined
                          })
                        }
                        className={inputClass}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="删除模型"
                        onClick={() => patch({ models: settings.models.filter((item) => item.id !== model.id) })}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center gap-2 bg-surface-muted/50 px-4 py-3">
                    <input
                      value={newModel.label}
                      onChange={(event) => setNewModel({ ...newModel, label: event.target.value })}
                      placeholder="显示名称（可选）"
                      className={cn(inputClass, 'w-[150px] bg-surface')}
                    />
                    <input
                      list="available-model-options"
                      value={newModel.model}
                      onChange={(event) => {
                        const value = event.target.value
                        const window = inferContextWindow(value)
                        setNewModel({
                          ...newModel,
                          model: value,
                          label: value,
                          capability: inferCapability(value),
                          contextWindow: window ? String(window) : newModel.contextWindow
                        })
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') addModel()
                      }}
                      placeholder={
                        (fetched[activeProviderId]?.length ?? 0) > 0
                          ? '选择或输入模型 ID'
                          : '模型 ID，例如 gpt-4o'
                      }
                      className={cn(inputClass, 'min-w-[160px] flex-1 bg-surface')}
                    />
                    <datalist id="available-model-options">
                      {(fetched[activeProviderId] ?? []).map((model) => (
                        <option key={model} value={model} />
                      ))}
                    </datalist>
                    <select
                      value={activeProviderId}
                      onChange={(event) => setNewModel({ ...newModel, providerId: event.target.value })}
                      className={cn(inputClass, 'w-[130px] bg-surface')}
                      disabled={settings.providers.length === 0}
                    >
                      {settings.providers.map((provider) => (
                        <option key={provider.id} value={provider.id}>
                          {provider.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newModel.capability}
                      onChange={(event) =>
                        setNewModel({ ...newModel, capability: event.target.value as ModelCapability })
                      }
                      className={cn(inputClass, 'w-[92px] bg-surface')}
                    >
                      {CAPABILITIES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={newModel.contextWindow}
                      onChange={(event) => setNewModel({ ...newModel, contextWindow: event.target.value })}
                      placeholder="上下文（不填为最大）"
                      className={cn(inputClass, 'w-[128px] bg-surface')}
                    />
                    <Button variant="secondary" onClick={addModel} disabled={settings.providers.length === 0}>
                      <Plus className="h-3.5 w-3.5" />
                      添加
                    </Button>
                  </div>
                </Section>

                <Section title="默认模型">
                  <Row label="默认对话模型">
                    <select
                      value={settings.defaultTextModelId ?? ''}
                      onChange={(event) => patch({ defaultTextModelId: event.target.value || null })}
                      className={cn(inputClass, 'w-[200px]')}
                    >
                      <option value="">未设置</option>
                      {settings.models
                        .filter((model) => model.capability === 'chat' || model.capability === 'vision')
                        .map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.label}
                          </option>
                        ))}
                    </select>
                  </Row>
                  <Row label="默认生图模型">
                    <select
                      value={settings.defaultImageModelId ?? ''}
                      onChange={(event) => patch({ defaultImageModelId: event.target.value || null })}
                      className={cn(inputClass, 'w-[200px]')}
                    >
                      <option value="">未设置</option>
                      {settings.models
                        .filter((model) => model.capability === 'image')
                        .map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.label}
                          </option>
                        ))}
                    </select>
                  </Row>
                  <Row label="默认语音模型">
                    <select
                      value={settings.defaultVoiceModelId ?? ''}
                      onChange={(event) => patch({ defaultVoiceModelId: event.target.value || null })}
                      className={cn(inputClass, 'w-[200px]')}
                    >
                      <option value="">系统语音</option>
                      {settings.models
                        .filter((model) => model.capability === 'tts')
                        .map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.label}
                          </option>
                        ))}
                    </select>
                  </Row>
                </Section>
              </>
            )}

            {tab === 'chat' && (
              <>
                <Section title="提示词与参数" description="不预置任何系统提示词，留空即使用模型默认行为；需要时在此自行输入。">
                  <Row label="系统提示词（可选）" stacked>
                    <textarea
                      rows={4}
                      value={settings.systemPrompt}
                      onChange={(event) => patch({ systemPrompt: event.target.value })}
                      placeholder="留空则不发送系统提示词。示例：你是一位严谨的技术顾问，回答时先给结论。"
                      className={cn(inputClass, 'resize-none leading-relaxed')}
                    />
                  </Row>
                  <Row label="温度" hint={`当前 ${settings.temperature.toFixed(1)}，值越高回答越发散。`}>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.1}
                      value={settings.temperature}
                      onChange={(event) => patch({ temperature: Number(event.target.value) })}
                      className="w-[180px] accent-[var(--ink)]"
                    />
                  </Row>
                  <Row label="最大输出长度" hint={settings.maxTokens === null ? '当前不限制输出长度，由模型决定。' : '限制单次回答的最大 token 数。'}>
                    <div className="flex items-center gap-2">
                      {settings.maxTokens !== null && (
                        <input
                          type="number"
                          min={256}
                          step={256}
                          value={settings.maxTokens}
                          onChange={(event) => patch({ maxTokens: Number(event.target.value) || 4096 })}
                          className={cn(inputClass, 'w-[110px]')}
                        />
                      )}
                      <Switch
                        checked={settings.maxTokens === null}
                        onChange={(value) => patch({ maxTokens: value ? null : 4096 })}
                        label="不限制输出长度"
                      />
                      <span className="text-[11.5px] text-muted">不限</span>
                    </div>
                  </Row>
                  <Row label="思考深度" hint="越深越适合复杂推理，响应也会更慢。">
                    <select
                      value={settings.thinkingDepth}
                      onChange={(event) =>
                        patch({ thinkingDepth: event.target.value as Settings['thinkingDepth'] })
                      }
                      className={cn(inputClass, 'w-[120px]')}
                    >
                      <option value="off">关闭</option>
                      <option value="low">低</option>
                      <option value="medium">中</option>
                      <option value="high">高</option>
                    </select>
                  </Row>
                </Section>

                <Section title="联网搜索" description="DuckDuckGo 免密钥即可使用，也可换成带 Key 的搜索服务。">
                  <Row label="搜索源">
                    <select
                      value={settings.search.provider}
                      onChange={(event) =>
                        patch({
                          search: { ...settings.search, provider: event.target.value as Settings['search']['provider'] }
                        })
                      }
                      className={cn(inputClass, 'w-[200px]')}
                    >
                      <option value="duckduckgo">DuckDuckGo（免 Key）</option>
                      <option value="tavily">Tavily</option>
                      <option value="serper">Serper (Google)</option>
                      <option value="bing">Bing Web Search</option>
                      <option value="brave">Brave Search</option>
                      <option value="searxng">SearXNG</option>
                    </select>
                  </Row>
                  {settings.search.provider === 'tavily' && (
                    <Row label="Tavily API Key">
                      <input
                        type="password"
                        value={settings.search.tavilyApiKey}
                        onChange={(event) =>
                          patch({ search: { ...settings.search, tavilyApiKey: event.target.value } })
                        }
                        className={cn(inputClass, 'w-[240px]')}
                      />
                    </Row>
                  )}
                  {settings.search.provider === 'serper' && (
                    <Row label="Serper API Key">
                      <input
                        type="password"
                        value={settings.search.serperApiKey}
                        onChange={(event) =>
                          patch({ search: { ...settings.search, serperApiKey: event.target.value } })
                        }
                        className={cn(inputClass, 'w-[240px]')}
                      />
                    </Row>
                  )}
                  {settings.search.provider === 'bing' && (
                    <Row label="Bing API Key">
                      <input
                        type="password"
                        value={settings.search.bingApiKey}
                        onChange={(event) =>
                          patch({ search: { ...settings.search, bingApiKey: event.target.value } })
                        }
                        className={cn(inputClass, 'w-[240px]')}
                      />
                    </Row>
                  )}
                  {settings.search.provider === 'brave' && (
                    <Row label="Brave API Key">
                      <input
                        type="password"
                        value={settings.search.braveApiKey}
                        onChange={(event) =>
                          patch({ search: { ...settings.search, braveApiKey: event.target.value } })
                        }
                        className={cn(inputClass, 'w-[240px]')}
                      />
                    </Row>
                  )}
                  {settings.search.provider === 'searxng' && (
                    <Row label="SearXNG 地址">
                      <input
                        value={settings.search.searxngUrl}
                        onChange={(event) =>
                          patch({ search: { ...settings.search, searxngUrl: event.target.value } })
                        }
                        placeholder="https://searx.example.com"
                        className={cn(inputClass, 'w-[240px]')}
                      />
                    </Row>
                  )}
                  <Row label="测试搜索" stacked>
                    <div className="flex gap-2">
                      <input
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        className={inputClass}
                      />
                      <Button variant="secondary" disabled={testingSearch} onClick={() => void runSearchTest()}>
                        {testingSearch ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '测试'}
                      </Button>
                    </div>
                    {searchResult && (
                      <div className="mt-2 rounded-lg border border-line bg-surface-muted/60 p-3 text-[12px]">
                        <div className={searchResult.ok ? 'text-ink-soft' : 'text-[var(--danger)]'}>
                          {searchResult.message}
                        </div>
                        {searchResult.hits.map((hit, index) => (
                          <div key={index} className="mt-2 border-t border-line pt-2 first:border-0 first:pt-0">
                            <div className="truncate font-medium text-ink">{hit.title}</div>
                            <div className="truncate text-[11px] text-faint">{hit.url}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Row>
                </Section>
              </>
            )}

            {tab === 'data' && (
              <>
                <Section title="备份与迁移" description="导出的 JSON 包含全部对话与设置（含 API Key，请注意保管）。">
                  <Row label="导出聊天记录">
                    <Button variant="secondary" onClick={() => void exportBackup()}>
                      导出 JSON
                    </Button>
                  </Row>
                  <Row label="导入聊天记录" hint="导入后会覆盖当前对话列表。">
                    <Button variant="secondary" onClick={() => void importBackup()}>
                      选择文件
                    </Button>
                  </Row>
                </Section>

                <Section title="危险操作">
                  <Row label="清空所有对话" hint="仅删除本机对话记录，不影响模型设置。">
                    <Button variant="danger" onClick={() => setConfirmClear(true)}>
                      清空
                    </Button>
                  </Row>
                </Section>
              </>
            )}

            {tab === 'about' && (
              <>
                <div className="mb-6 flex items-center gap-3 rounded-xl border border-line bg-surface p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink">
                    <Bot className="h-5 w-5 text-inverse" strokeWidth={1.8} />
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold text-ink">Modern AI Chat Desktop</div>
                    <div className="text-[12px] text-muted">版本 0.1.0 · 轻量级多模型 AI 对话客户端</div>
                  </div>
                </div>
                <Section title="项目介绍">
                  <Row label="定位" hint="面向个人与小团队的高保真 AI 桌面客户端，支持多供应商、图片、文档与语音。">
                    <span className="text-[12px] text-muted">Electron + React + TypeScript</span>
                  </Row>
                  <Row label="能力" hint="文本对话、视觉理解、图片生成、语音朗读与转写、联网搜索与网页读取。">
                    <span className="text-[12px] text-muted">多模态</span>
                  </Row>
                  <Row label="数据" hint="所有对话与密钥仅保存在本机用户目录，不上传到第三方服务器。">
                    <span className="text-[12px] text-muted">本地优先</span>
                  </Row>
                </Section>
                <Section title="快捷操作">
                  <Row label="发送消息">
                    <kbd className="rounded border border-line bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">Enter</kbd>
                  </Row>
                  <Row label="换行">
                    <kbd className="rounded border border-line bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">
                      Shift + Enter
                    </kbd>
                  </Row>
                  <Row label="搜索对话">
                    <span className="text-[12px] text-muted">侧边栏搜索框</span>
                  </Row>
                </Section>
              </>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={confirmClear}
        title="清空所有对话"
        description="所有对话记录将被删除，且无法恢复。"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              className="bg-[var(--danger)] text-white"
              onClick={() => {
                clearAll()
                setConfirmClear(false)
                notify('已清空对话')
              }}
            >
              确认清空
            </Button>
          </>
        }
      />
    </div>
  )
}
