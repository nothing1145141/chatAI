import { create } from 'zustand'
import type { Attachment, ChatMode, ChatMessage, Conversation, ModelCapability, Settings, Usage } from '@shared/types'
import type { BackupPayload } from '@shared/api'
import { api, hasNativeBridge } from './lib/bridge'
import { fallbackSettings } from './lib/defaults'
import { mockAnswer, mockImage } from './lib/mock'
import { buildUsage, estimateMessageTokens, estimateMessagesTokens, estimateTokens } from './lib/tokens'
import { titleFrom, uid } from './lib/utils'

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function estimateUsageAt(messages: ChatMessage[], index: number, durationMs = 0): Usage | undefined {
  const message = messages[index]
  if (!message || message.role !== 'assistant' || message.usage) return message?.usage
  if (!message.content && !(message.images ?? []).length && !(message.toolSteps ?? []).length) return undefined

  const history = messages.slice(0, index)
  const toolTokens = (message.toolSteps ?? []).reduce(
    (sum, step) =>
      sum +
      estimateTokens(step.name) +
      estimateTokens(JSON.stringify(step.args)) +
      estimateTokens(step.result),
    0
  )
  const promptTokens = estimateMessagesTokens(history) + 12 + toolTokens
  const completionTokens = estimateMessageTokens(message)
  return buildUsage(promptTokens, completionTokens, durationMs, true)
}

function estimateTurnUsage(messages: ChatMessage[], assistantId: string, durationMs = 0): Usage | undefined {
  const index = messages.findIndex((message) => message.id === assistantId)
  if (index < 0) return undefined
  return estimateUsageAt(messages, index, durationMs)
}

function withHistoricalUsage(conversations: Conversation[]): Conversation[] {
  return conversations.map((conversation) => {
    let changed = false
    const messages = conversation.messages.map((message, index) => {
      if (message.role !== 'assistant' || message.usage) return message
      const usage = estimateUsageAt(conversation.messages, index)
      if (!usage) return message
      changed = true
      return { ...message, usage }
    })
    return changed ? { ...conversation, messages } : conversation
  })
}

function pickModel(settings: Settings, mode: ChatMode, preferred?: string | null): string | null {
  const disabled = new Set(settings.providers.filter((item) => item.enabled === false).map((item) => item.id))
  const models = settings.models.filter((model) => !disabled.has(model.providerId))
  if (preferred && models.some((model) => model.id === preferred)) return preferred

  const byDefault = (key: keyof Settings, capability: ModelCapability[]): string | null => {
    const value = settings[key] as string | null
    if (value && models.some((model) => model.id === value)) return value
    return models.find((model) => capability.includes(model.capability))?.id ?? null
  }

  if (mode === 'image') return byDefault('defaultImageModelId', ['image'])
  if (mode === 'voice') {
    return (
      byDefault('defaultVoiceModelId', ['tts', 'chat', 'vision']) ??
      byDefault('defaultTextModelId', ['chat', 'vision'])
    )
  }
  return byDefault('defaultTextModelId', ['chat', 'vision'])
}

function seedConversations(): Conversation[] {
  const now = Date.now()
  return [
    {
      id: 'seed_perf',
      title: 'React 渲染性能排查',
      mode: 'text',
      modelId: null,
      createdAt: now - 1000 * 60 * 50,
      updatedAt: now - 1000 * 60 * 12,
      messages: [
        {
          id: 'seed_1',
          role: 'user',
          content: '我的列表页滚动时很卡，帮我梳理一下 React 渲染性能的排查思路。',
          createdAt: now - 1000 * 60 * 50
        },
        {
          id: 'seed_2',
          role: 'assistant',
          modelLabel: 'GPT-4o',
          createdAt: now - 1000 * 60 * 12,
          content:
            '滚动卡顿通常来自「渲染范围过大」而不是计算本身。\n\n### 建议按这个顺序排查\n\n1. 用 Profiler 录制滚动过程，确认究竟是哪些组件在重复渲染；\n2. 检查父组件是否每次渲染都创建新的回调或对象；\n3. 列表项保证稳定的 `key`，并用 `memo` 包裹；\n4. 大列表考虑虚拟滚动。\n\n```tsx\nconst Row = memo(function Row({ item }: { item: Item }) {\n  return <div className="row">{item.title}</div>\n})\n```\n\n如果方便，把列表组件发我，我可以直接给出改造后的版本。'
        }
      ]
    },
    {
      id: 'seed_writing',
      title: '产品发布文案优化',
      mode: 'text',
      modelId: null,
      createdAt: now - 1000 * 60 * 60 * 26,
      updatedAt: now - 1000 * 60 * 60 * 25,
      favorite: true,
      messages: [
        {
          id: 'seed_3',
          role: 'user',
          content: '帮我把这段发布文案改得更有说服力：我们做了很多努力来提升用户体验。',
          createdAt: now - 1000 * 60 * 60 * 26
        },
        {
          id: 'seed_4',
          role: 'assistant',
          modelLabel: 'Claude Sonnet 4.5',
          createdAt: now - 1000 * 60 * 60 * 25,
          content:
            '原句的问题在于「努力」无法被感知，读者需要的是**可验证的变化**。\n\n### 改写\n\n> 打开速度从 3.2 秒降到 0.9 秒，列表滚动稳定在 60 帧。\n\n### 为什么更好\n\n- 用数字替代形容词，读者可以立刻判断价值；\n- 一句话给出「之前 / 之后」的对比，形成记忆点；\n- 不需要任何补充说明，就能被转发。\n\n如果还有更多指标，我可以把它们组织成一段 3 行的发布摘要。'
        }
      ]
    },
    {
      id: 'seed_idea',
      title: '三个独立产品创意',
      mode: 'text',
      modelId: null,
      createdAt: now - 1000 * 60 * 60 * 80,
      updatedAt: now - 1000 * 60 * 60 * 79,
      messages: [
        {
          id: 'seed_5',
          role: 'user',
          content: '给我三个适合个人开发者做的 AI 产品创意。',
          createdAt: now - 1000 * 60 * 60 * 80
        },
        {
          id: 'seed_6',
          role: 'assistant',
          modelLabel: 'DeepSeek V3',
          createdAt: now - 1000 * 60 * 60 * 79,
          content:
            '### 1. 会议纪要自动归档工具\n\n面向中小团队的会议记录整理，主打「录音进、结构化纪要 + 待办出」。差异化在于把纪要直接同步到任务系统。\n\n### 2. 个人知识库问答\n\n把收藏的文章、PDF、笔记变成可检索的私人助理。难点是导入体验，机会也在导入体验。\n\n### 3. 电商详情页文案工厂\n\n输入商品参数，输出多平台适配的标题、卖点与详情页结构。付费意愿强，交付边界清晰。\n\n| 创意 | 难度 | 付费意愿 |\n| --- | --- | --- |\n| 会议纪要 | 中 | 高 |\n| 知识库问答 | 高 | 中 |\n| 文案工厂 | 低 | 高 |'
        }
      ]
    }
  ]
}

interface ToastState {
  id: number
  message: string
  kind: 'info' | 'error'
}

export interface AppState {
  hydrated: boolean
  settings: Settings
  conversations: Conversation[]
  activeId: string | null
  view: 'chat' | 'settings'
  sidebarCollapsed: boolean
  streaming: boolean
  generating: boolean
  toast: ToastState | null
  hydrate: () => Promise<void>
  notify: (message: string, kind?: 'info' | 'error') => void
  setView: (view: 'chat' | 'settings') => void
  toggleSidebar: () => void
  createConversation: (mode: ChatMode) => void
  selectConversation: (id: string) => void
  renameConversation: (id: string, title: string) => void
  deleteConversation: (id: string) => void
  toggleFavorite: (id: string) => void
  setConversationModel: (convId: string, modelId: string) => void
  updateSettings: (patch: Partial<Settings>) => void
  sendMessage: (text: string, attachments: Attachment[]) => Promise<void>
  stop: () => void
  regenerate: (messageId: string) => Promise<void>
  editUserMessage: (messageId: string, text: string) => Promise<void>
  speak: (text: string) => Promise<void>
  transcribe: (attachment: Attachment) => Promise<string | null>
  clearAll: () => void
  exportBackup: () => Promise<void>
  importBackup: () => Promise<void>
}

const pending = new Map<string, { convId: string; assistantId: string; startedAt: number }>()
const stops = new Map<string, { cancelled: boolean }>()
let listenerBound = false

export const useAppStore = create<AppState>((set, get) => {
  const patchMessage = (convId: string, messageId: string, updater: (message: ChatMessage) => ChatMessage): void => {
    set((state) => ({
      conversations: state.conversations.map((conv) =>
        conv.id !== convId
          ? conv
          : {
              ...conv,
              updatedAt: Date.now(),
              messages: conv.messages.map((message) => (message.id === messageId ? updater(message) : message))
            }
      )
    }))
  }

  const appendText = (convId: string, messageId: string, delta: string): void => {
    patchMessage(convId, messageId, (message) => ({ ...message, content: message.content + delta }))
  }

  const settleTurn = (
    convId: string,
    assistantId: string,
    startedAt: number,
    reported?: Usage
  ): void => {
    const conv = get().conversations.find((item) => item.id === convId)
    const current = conv?.messages.find((item) => item.id === assistantId)
    if (!current || current.usage) return

    const durationMs = Math.max(Date.now() - startedAt, 1)
    const usage =
      reported && !reported.estimated && reported.totalTokens > 0
        ? reported
        : estimateTurnUsage(conv?.messages ?? [], assistantId, durationMs)
    if (usage) patchMessage(convId, assistantId, (message) => ({ ...message, usage }))
  }

  const runMockTurn = async (
    convId: string,
    assistantId: string,
    prompt: string,
    mode: ChatMode,
    webSearch: boolean
  ): Promise<void> => {
    const startedAt = Date.now()
    const flag = { cancelled: false }
    stops.set(assistantId, flag)
    try {
      if (webSearch && mode === 'text') {
        const stepId = uid('s_')
        patchMessage(convId, assistantId, (message) => ({
          ...message,
          toolSteps: [
            {
              id: stepId,
              name: 'web_search',
              args: { query: prompt.slice(0, 32) },
              result: '',
              ok: true
            }
          ]
        }))
        await sleep(650)
        if (flag.cancelled) return
        patchMessage(convId, assistantId, (message) => ({
          ...message,
          toolSteps: (message.toolSteps ?? []).map((step) =>
            step.id === stepId
              ? { ...step, result: '已检索 5 条网页结果，正在整理要点…' }
              : step
          )
        }))
        await sleep(450)
      }

      if (mode === 'image') {
        set({ generating: true })
        await sleep(1100)
        if (flag.cancelled) return
        patchMessage(convId, assistantId, (message) => ({
          ...message,
          content: mockAnswer(prompt, 'image'),
          images: [mockImage(prompt)]
        }))
        return
      }

      const answer = mockAnswer(prompt, mode)
      let cursor = 0
      while (cursor < answer.length && !flag.cancelled) {
        const chunk = answer.slice(cursor, cursor + 3)
        cursor += 3
        appendText(convId, assistantId, chunk)
        await sleep(12)
      }
    } finally {
      stops.delete(assistantId)
      settleTurn(convId, assistantId, startedAt)
      set({ streaming: false, generating: false })
      if (mode === 'voice') {
        const conv = get().conversations.find((item) => item.id === convId)
        const message = conv?.messages.find((item) => item.id === assistantId)
        if (message?.content) void get().speak(message.content)
      }
    }
  }

  const runRealTurn = async (
    convId: string,
    assistantId: string,
    mode: ChatMode,
    modelId: string | null
  ): Promise<void> => {
    const started = await (async (): Promise<boolean> => {
      if (mode === 'image') {
        if (!modelId) return false
        set({ generating: true })
        const result = await api.image.generate(
          get().conversations.find((c) => c.id === convId)?.messages.slice(-2)[0]?.content ?? '',
          modelId
        )
        if (result.image) patchMessage(convId, assistantId, (message) => ({ ...message, images: [result.image as string] }))
        else patchMessage(convId, assistantId, (message) => ({ ...message, error: result.error ?? '生成失败' }))
        set({ generating: false })
        return true
      }
      if (!modelId) return false
      const requestId = uid('r_')
      const startedAt = Date.now()
      pending.set(requestId, { convId, assistantId, startedAt })
      set({ streaming: true })
      const conv = get().conversations.find((item) => item.id === convId)
      if (!conv) {
        pending.delete(requestId)
        return true
      }
      try {
        await api.chat.start({
          requestId,
          messages: conv.messages.filter((message) => message.id !== assistantId),
          modelId,
          webSearch: get().settings.webSearchEnabled
        })
      } catch (error: any) {
        settleTurn(convId, assistantId, startedAt)
        pending.delete(requestId)
        set({ streaming: false })
        patchMessage(convId, assistantId, (message) => ({
          ...message,
          error: String(error?.message ?? error)
        }))
      }
      return true
    })()

    if (!started) {
      const conv = get().conversations.find((item) => item.id === convId)
      const userMessage = [...(conv?.messages ?? [])].reverse().find((message) => message.role === 'user')
      await runMockTurn(convId, assistantId, userMessage?.content ?? '', mode, get().settings.webSearchEnabled)
    }
  }

  const runTurn = async (
    convId: string,
    assistantId: string,
    prompt: string,
    mode: ChatMode,
    webSearch: boolean
  ): Promise<void> => {
    const state = get()
    const conv = state.conversations.find((item) => item.id === convId)
    if (!conv) return
    const modelId = conv.modelId ?? pickModel(state.settings, mode)
    const model = state.settings.models.find((item) => item.id === modelId)
    const provider = state.settings.providers.find((item) => item.id === model?.providerId)
    const real = hasNativeBridge && Boolean(provider?.apiKey) && Boolean(modelId)

    if (real) {
      await runRealTurn(convId, assistantId, mode, modelId)
      if (mode === 'voice') {
        const message = get()
          .conversations.find((item) => item.id === convId)
          ?.messages.find((item) => item.id === assistantId)
        if (message?.content) void get().speak(message.content)
      }
      return
    }

    set({ streaming: mode !== 'image' })
    await runMockTurn(convId, assistantId, prompt, mode, webSearch)
  }

  const bindListener = (): void => {
    if (listenerBound || !hasNativeBridge) return
    listenerBound = true
    api.chat.onEvent((event) => {
      const target = pending.get(event.requestId)
      if (!target) return
      patchMessage(target.convId, target.assistantId, (message) => {
        if (event.type === 'text') return { ...message, content: message.content + event.delta }
        if (event.type === 'tool-start') {
          return {
            ...message,
            toolSteps: [
              ...(message.toolSteps ?? []),
              { id: event.step.id, name: event.step.name, args: event.step.args, result: '', ok: true }
            ]
          }
        }
        if (event.type === 'tool-end') {
          return {
            ...message,
            toolSteps: (message.toolSteps ?? []).map((step) =>
              step.id === event.step.id ? event.step : step
            )
          }
        }
        if (event.type === 'error') return { ...message, error: event.message }
        return message
      })
      if (event.type === 'done') {
        settleTurn(target.convId, target.assistantId, target.startedAt, event.usage)
      }
      if (event.type === 'error') {
        settleTurn(target.convId, target.assistantId, target.startedAt)
      }
      if (event.type === 'done' || event.type === 'error') {
        pending.delete(event.requestId)
        if (pending.size === 0) set({ streaming: false })
      }
    })
  }

  return {
    hydrated: false,
    settings: fallbackSettings,
    conversations: [],
    activeId: null,
    view: 'chat',
    sidebarCollapsed: false,
    streaming: false,
    generating: false,
    toast: null,

    hydrate: async () => {
      bindListener()
      const [settings, conversations] = await Promise.all([api.settings.get(), api.conv.load()])
      const list = withHistoricalUsage(conversations.length > 0 ? conversations : seedConversations())
      set({
        settings: { ...fallbackSettings, ...settings },
        conversations: list,
        activeId: list[0]?.id ?? null,
        hydrated: true
      })
      if (conversations.length === 0) void api.conv.saveAll(list)
    },

    notify: (message, kind = 'info') => {
      const toast = { id: Date.now(), message, kind }
      set({ toast })
      setTimeout(() => {
        if (get().toast?.id === toast.id) set({ toast: null })
      }, 2600)
    },

    setView: (view) => set({ view }),
    toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

    createConversation: (mode) => {
      const modelId = pickModel(get().settings, mode)
      const conv: Conversation = {
        id: uid('c_'),
        title: mode === 'image' ? '新的图片' : mode === 'voice' ? '新的语音对话' : '新的对话',
        mode,
        modelId,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      set((state) => ({ conversations: [conv, ...state.conversations], activeId: conv.id, view: 'chat' }))
    },

    selectConversation: (id) => set({ activeId: id, view: 'chat' }),

    renameConversation: (id, title) => {
      const clean = title.trim()
      if (!clean) return
      set((state) => ({
        conversations: state.conversations.map((conv) =>
          conv.id === id ? { ...conv, title: clean, updatedAt: Date.now() } : conv
        )
      }))
    },

    deleteConversation: (id) => {
      set((state) => {
        const conversations = state.conversations.filter((conv) => conv.id !== id)
        return {
          conversations,
          activeId: state.activeId === id ? (conversations[0]?.id ?? null) : state.activeId
        }
      })
    },

    toggleFavorite: (id) => {
      set((state) => ({
        conversations: state.conversations.map((conv) =>
          conv.id === id ? { ...conv, favorite: !conv.favorite } : conv
        )
      }))
    },

    setConversationModel: (convId, modelId) => {
      set((state) => ({
        conversations: state.conversations.map((conv) =>
          conv.id === convId ? { ...conv, modelId } : conv
        )
      }))
    },

    updateSettings: (patch) => {
      const next = { ...get().settings, ...patch }
      set({ settings: next })
      void api.settings.save(next)
    },

    sendMessage: async (text, attachments) => {
      const state = get()
      if (state.streaming || state.generating) return
      const conv = state.conversations.find((item) => item.id === state.activeId)
      if (!conv) return
      const content = text.trim()
      if (!content && attachments.length === 0) return

      if (state.settings.models.length === 0) {
        state.notify('请先在设置中添加供应商与模型', 'error')
        set({ view: 'settings' })
        return
      }

      const modelId = conv.modelId ?? pickModel(state.settings, conv.mode)
      if (!modelId) {
        state.notify(conv.mode === 'image' ? '还没有可用的生图模型' : '还没有可用的对话模型', 'error')
        set({ view: 'settings' })
        return
      }
      const model = state.settings.models.find((item) => item.id === modelId)
      const userMessage: ChatMessage = {
        id: uid('m_'),
        role: 'user',
        content,
        attachments: attachments.length > 0 ? attachments : undefined,
        createdAt: Date.now()
      }
      const assistantMessage: ChatMessage = {
        id: uid('m_'),
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        modelLabel: model?.label ?? 'AI'
      }

      set((prev) => ({
        conversations: prev.conversations.map((item) =>
          item.id !== conv.id
            ? item
            : {
                ...item,
                title: item.messages.length === 0 ? titleFrom(content || '新的对话') : item.title,
                modelId,
                messages: [...item.messages, userMessage, assistantMessage],
                updatedAt: Date.now()
              }
        )
      }))

      await runTurn(conv.id, assistantMessage.id, content, conv.mode, state.settings.webSearchEnabled)
    },

    stop: () => {
      for (const [id, flag] of stops) {
        flag.cancelled = true
        stops.delete(id)
      }
      for (const [requestId, target] of pending) {
        void api.chat.abort(requestId)
        settleTurn(target.convId, target.assistantId, target.startedAt)
        pending.delete(requestId)
      }
      set({ streaming: false, generating: false })
    },

    regenerate: async (messageId) => {
      const state = get()
      const conv = state.conversations.find((item) => item.id === state.activeId)
      if (!conv) return
      const index = conv.messages.findIndex((message) => message.id === messageId)
      if (index < 0) return
      const userMessage = [...conv.messages.slice(0, index)].reverse().find((message) => message.role === 'user')
      if (!userMessage) return

      const assistantMessage: ChatMessage = {
        id: uid('m_'),
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        modelLabel: state.settings.models.find((model) => model.id === conv.modelId)?.label ?? 'AI'
      }
      set((prev) => ({
        conversations: prev.conversations.map((item) =>
          item.id !== conv.id
            ? item
            : { ...item, messages: [...item.messages.slice(0, index), assistantMessage], updatedAt: Date.now() }
        )
      }))
      await runTurn(conv.id, assistantMessage.id, userMessage.content, conv.mode, state.settings.webSearchEnabled)
    },

    editUserMessage: async (messageId, text) => {
      const state = get()
      const conv = state.conversations.find((item) => item.id === state.activeId)
      if (!conv) return
      const index = conv.messages.findIndex((message) => message.id === messageId)
      if (index < 0) return
      const content = text.trim()
      if (!content) return

      const assistantMessage: ChatMessage = {
        id: uid('m_'),
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        modelLabel: state.settings.models.find((model) => model.id === conv.modelId)?.label ?? 'AI'
      }
      set((prev) => ({
        conversations: prev.conversations.map((item) =>
          item.id !== conv.id
            ? item
            : {
                ...item,
                messages: [
                  ...item.messages.slice(0, index),
                  { ...item.messages[index], content },
                  assistantMessage
                ],
                updatedAt: Date.now()
              }
        )
      }))
      await runTurn(conv.id, assistantMessage.id, content, conv.mode, state.settings.webSearchEnabled)
    },

    speak: async (text) => {
      const settings = get().settings
      const result = await api.tts.speak(text, settings.defaultVoiceModelId ?? undefined)
      if (result.audio) {
        const audio = new Audio(result.audio)
        await audio.play().catch(() => undefined)
        return
      }
      if (result.fallback && settings.tts.browserFallback && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text.slice(0, 1800))
        utterance.lang = 'zh-CN'
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(utterance)
        return
      }
      if (result.error) get().notify(result.error, 'error')
    },

    transcribe: async (attachment) => {
      if (!attachment.dataUrl) return null
      const result = await api.stt.transcribe({
        name: attachment.name,
        mime: attachment.mime,
        dataUrl: attachment.dataUrl
      })
      if (result.text) return result.text
      if (result.error) get().notify(result.error, 'error')
      return null
    },

    clearAll: () => {
      set({ conversations: [], activeId: null })
      void api.conv.saveAll([])
    },

    exportBackup: async () => {
      const payload: BackupPayload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: get().settings,
        conversations: get().conversations
      }
      const result = await api.data.export(payload)
      if (result.ok) get().notify('已导出备份文件')
      else if (result.error) get().notify(result.error, 'error')
    },

    importBackup: async () => {
      const result = await api.data.import()
      if (!result.ok) {
        if (result.error) get().notify(result.error, 'error')
        return
      }
      const data = result.data
      if (!data) return
      const conversations = Array.isArray(data.conversations) ? data.conversations : []
      const settings = data.settings ? { ...fallbackSettings, ...data.settings } : get().settings
      const restored = withHistoricalUsage(conversations)
      set({
        conversations: restored,
        settings,
        activeId: restored[0]?.id ?? null
      })
      void api.settings.save(settings)
      void api.conv.saveAll(restored)
      get().notify('导入完成')
    }
  }
})

let saveTimer: ReturnType<typeof setTimeout> | null = null
useAppStore.subscribe((state, prev) => {
  if (!state.hydrated || state.conversations === prev.conversations) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    void api.conv.saveAll(useAppStore.getState().conversations)
  }, 400)
})
