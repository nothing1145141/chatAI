import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Filter,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Plus,
  Pencil,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Volume2,
  X
} from 'lucide-react'
import type { ModelCapability, ModelEntry, Provider, ProviderKind, Settings } from '@shared/types'
import { api } from '../lib/bridge'
import { useAppStore } from '../store'
import { inferCapability, inferContextWindow } from '../lib/models'
import { cn, uid } from '../lib/utils'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Menu, MenuItem } from './ui/Menu'
import { Switch } from './ui/Switch'

const CAPABILITIES: { value: ModelCapability; label: string; icon: typeof MessageSquare }[] = [
  { value: 'chat', label: '对话', icon: MessageSquare },
  { value: 'vision', label: '视觉', icon: Eye },
  { value: 'image', label: '生图', icon: ImageIcon },
  { value: 'tts', label: '语音', icon: Volume2 }
]

const CAPABILITY_LABEL: Record<ModelCapability, string> = {
  chat: '对话',
  vision: '视觉',
  image: '生图',
  tts: '语音'
}

const KEY_HELP: Record<ProviderKind, string> = {
  openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://console.anthropic.com/settings/keys'
}

const inputClass =
  'w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-line-strong'

function defaultKeyFor(capability: ModelCapability): keyof Settings {
  if (capability === 'image') return 'defaultImageModelId'
  if (capability === 'tts') return 'defaultVoiceModelId'
  return 'defaultTextModelId'
}

export function ProviderManager() {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const notify = useAppStore((state) => state.notify)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [modelQuery, setModelQuery] = useState('')
  const [capabilityFilter, setCapabilityFilter] = useState<ModelCapability | 'all'>('all')
  const [sortBy, setSortBy] = useState<'name' | 'added'>('name')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [testingId, setTestingId] = useState<string | null>(null)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Provider | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [newModel, setNewModel] = useState({
    model: '',
    label: '',
    capability: 'chat' as ModelCapability,
    contextWindow: ''
  })

  const providers = settings.providers
  const selected = providers.find((item) => item.id === selectedId) ?? providers[0] ?? null

  useEffect(() => {
    if (!selectedId && providers.length > 0) setSelectedId(providers[0].id)
    if (selectedId && !providers.some((item) => item.id === selectedId)) {
      setSelectedId(providers[0]?.id ?? null)
    }
  }, [providers, selectedId])

  const patch = (partial: Partial<Settings>): void => updateSettings(partial)

  const saveCurrent = async (): Promise<Settings> => {
    const current = useAppStore.getState().settings
    await api.settings.save(current)
    return current
  }

  const updateProvider = (id: string, partial: Partial<Provider>): void => {
    patch({ providers: settings.providers.map((item) => (item.id === id ? { ...item, ...partial } : item)) })
  }

  const updateModel = (id: string, partial: Partial<ModelEntry>): void => {
    patch({ models: settings.models.map((item) => (item.id === id ? { ...item, ...partial } : item)) })
  }

  const createProvider = (): void => {
    const provider: Provider = {
      id: uid('p_'),
      name: `自定义供应商 ${settings.providers.length + 1}`,
      kind: 'openai',
      baseUrl: '',
      apiKey: '',
      enabled: true
    }
    patch({ providers: [...settings.providers, provider] })
    setSelectedId(provider.id)
    setQuery('')
  }

  const removeProvider = (provider: Provider): void => {
    const models = settings.models.filter((model) => model.providerId !== provider.id)
    patch({
      providers: settings.providers.filter((item) => item.id !== provider.id),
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
    setPendingDelete(null)
    notify(`已删除供应商 ${provider.name}`)
  }

  const testProvider = async (provider: Provider): Promise<void> => {
    if (!provider.apiKey.trim()) {
      notify('请先填写 API Key', 'error')
      return
    }
    setTestingId(provider.id)
    try {
      await saveCurrent()
      const result = await api.models.list(provider.id)
      if (result.error) notify(result.error, 'error')
      else notify(`连接成功，共 ${result.models?.length ?? 0} 个可用模型`)
    } catch (error: any) {
      notify(String(error?.message ?? error), 'error')
    } finally {
      setTestingId(null)
    }
  }

  const syncModels = async (provider: Provider): Promise<void> => {
    if (!provider.apiKey.trim()) {
      notify('请先填写 API Key', 'error')
      return
    }
    setSyncingId(provider.id)
    try {
      await saveCurrent()
      const result = await api.models.list(provider.id)
      if (result.error) {
        notify(result.error, 'error')
        return
      }
      const existing = new Set(
        useAppStore
          .getState()
          .settings.models.filter((model) => model.providerId === provider.id)
          .map((model) => model.model)
      )
      const incoming = (result.models ?? []).filter((id) => !existing.has(id))
      if (incoming.length === 0) {
        notify(`模型列表已是最新，共 ${existing.size} 个`)
        return
      }
      const additions: ModelEntry[] = incoming.map((id) => ({
        id: uid('m_'),
        label: id,
        model: id,
        providerId: provider.id,
        capability: inferCapability(id),
        contextWindow: inferContextWindow(id)
      }))
      patch({ models: [...useAppStore.getState().settings.models, ...additions] })
      notify(`已同步 ${additions.length} 个新模型`)
    } catch (error: any) {
      notify(String(error?.message ?? error), 'error')
    } finally {
      setSyncingId(null)
    }
  }

  const addModel = (): void => {
    if (!selected) return
    const id = newModel.model.trim()
    if (!id) {
      notify('请填写模型 ID', 'error')
      return
    }
    const entry: ModelEntry = {
      id: uid('m_'),
      label: newModel.label.trim() || id,
      model: id,
      providerId: selected.id,
      capability: newModel.capability,
      contextWindow: newModel.contextWindow ? Number(newModel.contextWindow) : inferContextWindow(id)
    }
    patch({ models: [...settings.models, entry] })
    setNewModel({ model: '', label: '', capability: 'chat', contextWindow: '' })
    setAddOpen(false)
  }

  const setDefault = (model: ModelEntry): void => {
    const key = defaultKeyFor(model.capability)
    const current = settings[key as keyof Settings] as string | null
    patch({ [key]: current === model.id ? null : model.id } as Partial<Settings>)
  }

  const filteredProviders = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return providers
    return providers.filter((provider) => provider.name.toLowerCase().includes(keyword))
  }, [providers, query])

  const providerModels = useMemo(() => {
    if (!selected) return []
    const keyword = modelQuery.trim().toLowerCase()
    const items = settings.models.filter((model) => {
      if (model.providerId !== selected.id) return false
      if (capabilityFilter !== 'all' && model.capability !== capabilityFilter) return false
      if (!keyword) return true
      return model.label.toLowerCase().includes(keyword) || model.model.toLowerCase().includes(keyword)
    })
    return sortBy === 'name' ? [...items].sort((a, b) => a.label.localeCompare(b.label)) : items
  }, [settings.models, selected, modelQuery, capabilityFilter, sortBy])

  const groups = CAPABILITIES.map((capability) => ({
    ...capability,
    items: providerModels.filter((model) => model.capability === capability.value)
  })).filter((group) => group.items.length > 0)

  const modelCount = selected
    ? settings.models.filter((model) => model.providerId === selected.id).length
    : 0

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[252px] shrink-0 flex-col border-r border-line bg-surface">
        <div className="p-2.5">
          <div className="flex h-8 items-center gap-2 rounded-lg border border-line bg-surface-muted/60 px-2.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-faint" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索服务商"
              className="w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-faint"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-faint hover:text-ink">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
          {filteredProviders.length === 0 && (
            <div className="px-2 py-10 text-center text-[12px] text-faint">
              {providers.length === 0 ? '还没有服务商' : '没有匹配的服务商'}
            </div>
          )}
          {filteredProviders.map((provider) => {
            const active = selected?.id === provider.id
            const enabled = provider.enabled !== false
            const ready = enabled && Boolean(provider.apiKey.trim())
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => setSelectedId(provider.id)}
                className={cn(
                  'mb-0.5 flex w-full items-center gap-2.5 rounded-[9px] px-2 py-2 text-left transition-colors',
                  active ? 'bg-surface-active' : 'hover:bg-surface-hover'
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] text-[11px] font-semibold uppercase',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-surface-muted text-muted'
                  )}
                >
                  {provider.name.trim().charAt(0) || '?'}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{provider.name}</span>
                <span
                  className={cn('h-1.5 w-1.5 shrink-0 rounded-full', ready ? 'bg-emerald-500' : 'bg-line-strong')}
                />
              </button>
            )
          })}
        </div>

        <div className="border-t border-line p-2">
          <button
            type="button"
            onClick={createProvider}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-line py-2 text-[12.5px] text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Plus className="h-3.5 w-3.5" />
            添加服务商
          </button>
        </div>
      </aside>

      <section className="min-h-0 flex-1 overflow-y-auto">
        {!selected ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-muted text-muted">
              <Plus className="h-5 w-5" />
            </div>
            <div className="text-[13px] font-medium text-ink">添加一个服务商开始使用</div>
            <p className="max-w-[320px] text-[12px] leading-relaxed text-muted">
              填写自己的 Base URL 与 API Key，不预置任何官方服务与密钥，数据只保存在本机。
            </p>
            <Button variant="primary" size="sm" onClick={createProvider}>
              <Plus className="h-3.5 w-3.5" />
              添加服务商
            </Button>
          </div>
        ) : (
          <div className="px-7 py-6">
            <header className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[12px] font-semibold uppercase text-[var(--accent)]">
                  {selected.name.trim().charAt(0) || '?'}
                </span>
                <div className="min-w-0">
                  <input
                    value={selected.name}
                    onChange={(event) => updateProvider(selected.id, { name: event.target.value })}
                    placeholder="服务商名称"
                    className="w-full truncate rounded-md border border-transparent bg-transparent py-0.5 text-[15px] font-semibold text-ink outline-none transition-colors hover:border-line focus:border-line-strong"
                  />
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                    <span>{selected.kind === 'openai' ? 'OpenAI 兼容接口' : 'Anthropic 接口'}</span>
                    <span className="text-faint">·</span>
                    <span>{modelCount} 个模型</span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Menu
                  trigger={
                    <Button variant="ghost" size="icon-sm" title="更多设置">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  }
                >
                  {(close) => (
                    <div>
                      <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wide text-faint">
                        接口类型
                      </div>
                      {([
                        { value: 'openai', label: 'OpenAI 兼容' },
                        { value: 'anthropic', label: 'Anthropic' }
                      ] as { value: ProviderKind; label: string }[]).map((item) => (
                        <MenuItem
                          key={item.value}
                          icon={selected.kind === item.value ? <Check className="h-3.5 w-3.5" /> : undefined}
                          onClick={() => {
                            updateProvider(selected.id, { kind: item.value })
                            close()
                          }}
                        >
                          {item.label}
                        </MenuItem>
                      ))}
                      <div className="my-1 h-px bg-line" />
                      <MenuItem
                        danger
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setPendingDelete(selected)
                          close()
                        }}
                      >
                        删除服务商
                      </MenuItem>
                    </div>
                  )}
                </Menu>
                <Switch
                  checked={selected.enabled !== false}
                  onChange={(value) => updateProvider(selected.id, { enabled: value })}
                  label="启用服务商"
                />
              </div>
            </header>

            <div className="mt-6 space-y-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-medium text-muted">API 密钥</span>
                  <button
                    type="button"
                    onClick={() => void api.openExternal(KEY_HELP[selected.kind])}
                    className="text-[11.5px] text-[var(--accent)] transition-opacity hover:opacity-80"
                  >
                    获取密钥
                  </button>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 transition-colors focus-within:border-line-strong">
                    <input
                      type={revealed[selected.id] ? 'text' : 'password'}
                      value={selected.apiKey}
                      onChange={(event) => updateProvider(selected.id, { apiKey: event.target.value })}
                      placeholder="粘贴你的 API Key"
                      className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-faint"
                    />
                    <button
                      type="button"
                      title={revealed[selected.id] ? '隐藏' : '显示'}
                      onClick={() =>
                        setRevealed((prev) => ({ ...prev, [selected.id]: !prev[selected.id] }))
                      }
                      className="shrink-0 text-faint transition-colors hover:text-ink"
                    >
                      {revealed[selected.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={testingId === selected.id}
                    onClick={() => void testProvider(selected)}
                    className="h-9 shrink-0"
                  >
                    {testingId === selected.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    检测
                  </Button>
                </div>
              </div>

              <div>
                <span className="text-[12px] font-medium text-muted">API 地址</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    value={selected.baseUrl}
                    onChange={(event) => updateProvider(selected.id, { baseUrl: event.target.value })}
                    placeholder={
                      selected.kind === 'openai' ? 'https://your-host/v1' : 'https://your-host'
                    }
                    className={cn(inputClass, 'h-9 flex-1 py-0')}
                  />
                </div>
              </div>
            </div>

            <div className="mt-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-semibold text-ink">模型</span>
                <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">
                  {modelCount}
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  <div className="flex h-8 w-[150px] items-center gap-1.5 rounded-lg border border-line px-2 transition-colors focus-within:border-line-strong">
                    <Search className="h-3 w-3 shrink-0 text-faint" />
                    <input
                      value={modelQuery}
                      onChange={(event) => setModelQuery(event.target.value)}
                      placeholder="搜索模型"
                      className="w-full bg-transparent text-[12px] text-ink outline-none placeholder:text-faint"
                    />
                  </div>
                  <Menu
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="筛选"
                        className={cn(capabilityFilter !== 'all' && 'text-ink')}
                      >
                        <Filter className="h-3.5 w-3.5" />
                      </Button>
                    }
                  >
                    {(close) => (
                      <div>
                        <MenuItem
                          icon={capabilityFilter === 'all' ? <Check className="h-3.5 w-3.5" /> : undefined}
                          onClick={() => {
                            setCapabilityFilter('all')
                            close()
                          }}
                        >
                          全部类型
                        </MenuItem>
                        {CAPABILITIES.map((item) => (
                          <MenuItem
                            key={item.value}
                            icon={capabilityFilter === item.value ? <Check className="h-3.5 w-3.5" /> : undefined}
                            onClick={() => {
                              setCapabilityFilter(item.value)
                              close()
                            }}
                          >
                            {item.label}
                          </MenuItem>
                        ))}
                        <div className="my-1 h-px bg-line" />
                        <MenuItem
                          icon={sortBy === 'name' ? <Check className="h-3.5 w-3.5" /> : undefined}
                          onClick={() => {
                            setSortBy('name')
                            close()
                          }}
                        >
                          按名称排序
                        </MenuItem>
                        <MenuItem
                          icon={sortBy === 'added' ? <Check className="h-3.5 w-3.5" /> : undefined}
                          onClick={() => {
                            setSortBy('added')
                            close()
                          }}
                        >
                          按添加顺序
                        </MenuItem>
                      </div>
                    )}
                  </Menu>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={syncingId === selected.id}
                    onClick={() => void syncModels(selected)}
                    className="h-8"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', syncingId === selected.id && 'animate-spin')} />
                    同步模型
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="手动添加模型"
                    onClick={() => setAddOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="mt-2">
                {providerModels.length === 0 && (
                  <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
                    <div className="text-[12.5px] text-muted">
                      {modelCount === 0 ? '还没有模型' : '没有匹配的模型'}
                    </div>
                    <div className="mt-1 text-[11.5px] text-faint">
                      {modelCount === 0
                        ? '填写密钥后点击「同步模型」，会从接口自动导入可用模型'
                        : '调整搜索词或筛选条件试试'}
                    </div>
                  </div>
                )}

                {groups.map((group) => {
                  const isCollapsed = collapsed[group.value]
                  return (
                    <div key={group.value} className="mb-3">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsed((prev) => ({ ...prev, [group.value]: !prev[group.value] }))
                        }
                        className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-surface-hover"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 text-faint" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-faint" />
                        )}
                        <group.icon className="h-3.5 w-3.5 text-muted" />
                        <span className="text-[12px] font-medium text-ink-soft">{group.label}</span>
                        <span className="text-[11px] text-faint">{group.items.length}</span>
                      </button>

                      {!isCollapsed &&
                        group.items.map((model) => {
                          const isDefault =
                            (settings[defaultKeyFor(model.capability) as keyof Settings] as string | null) ===
                            model.id
                          return (
                            <div
                              key={model.id}
                              className="group flex items-center gap-2 rounded-lg py-1.5 pl-[26px] pr-1.5 transition-colors hover:bg-surface-hover"
                            >
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-muted text-muted">
                                <group.icon className="h-3 w-3" />
                              </span>
                              <input
                                value={model.label}
                                onChange={(event) => updateModel(model.id, { label: event.target.value })}
                                className="min-w-0 flex-1 truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-[12.5px] text-ink outline-none hover:border-line focus:border-line-strong"
                              />
                              {model.model !== model.label && (
                                <span className="hidden max-w-[180px] truncate text-[11px] text-faint sm:block">
                                  {model.model}
                                </span>
                              )}
                              {isDefault && (
                                <span className="rounded border border-line px-1 text-[10px] text-muted">默认</span>
                              )}
                              <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                                <button
                                  type="button"
                                  title="设为默认"
                                  onClick={() => setDefault(model)}
                                  className="rounded-md p-1 text-muted transition-colors hover:bg-surface-active hover:text-ink"
                                >
                                  <Star className={cn('h-3.5 w-3.5', isDefault && 'fill-current text-ink')} />
                                </button>
                                <button
                                  type="button"
                                  title="删除模型"
                                  onClick={() =>
                                    patch({ models: settings.models.filter((item) => item.id !== model.id) })
                                  }
                                  className="rounded-md p-1 text-muted transition-colors hover:bg-surface-active hover:text-[var(--danger)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(pendingDelete)}
        title="删除服务商"
        description={
          pendingDelete
            ? `将同时移除「${pendingDelete.name}」下的所有模型，此操作不可撤销。`
            : undefined
        }
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setPendingDelete(null)}>
              取消
            </Button>
            <Button variant="danger" size="sm" onClick={() => pendingDelete && removeProvider(pendingDelete)}>
              删除
            </Button>
          </>
        }
      />

      <Dialog
        open={addOpen}
        title="添加模型"
        description="模型 ID 由服务商定义，添加后可自动推断用途与上下文窗口。"
        onClose={() => setAddOpen(false)}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setAddOpen(false)}>
              取消
            </Button>
            <Button variant="primary" size="sm" onClick={addModel}>
              添加
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <input
            value={newModel.model}
            onChange={(event) => {
              const value = event.target.value
              setNewModel({
                ...newModel,
                model: value,
                label: newModel.label || value,
                capability: inferCapability(value),
                contextWindow: inferContextWindow(value) ? String(inferContextWindow(value)) : ''
              })
            }}
            placeholder="模型 ID，例如 gpt-4o-mini"
            className={inputClass}
          />
          <input
            value={newModel.label}
            onChange={(event) => setNewModel({ ...newModel, label: event.target.value })}
            placeholder="显示名称（可选）"
            className={inputClass}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={newModel.capability}
              onChange={(event) =>
                setNewModel({ ...newModel, capability: event.target.value as ModelCapability })
              }
              className={inputClass}
            >
              {CAPABILITIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {CAPABILITY_LABEL[item.value]}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1000}
              step={1000}
              value={newModel.contextWindow}
              onChange={(event) => setNewModel({ ...newModel, contextWindow: event.target.value })}
              placeholder="上下文窗口"
              className={inputClass}
            />
          </div>
        </div>
      </Dialog>
    </div>
  )
}
