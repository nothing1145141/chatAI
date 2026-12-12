import type { AppApi, BackupPayload } from '@shared/api'
import type { Conversation, Settings } from '@shared/types'
import { fallbackSettings } from './defaults'

const SETTINGS_KEY = 'aurora.settings'
const CONVERSATIONS_KEY = 'aurora.conversations'

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

/** 浏览器中运行时的兜底实现，让界面可以脱离 Electron 预览 */
const browserApi: AppApi = {
  settings: {
    get: async () => readLocal<Settings>(SETTINGS_KEY, fallbackSettings),
    save: async (settings: Settings) => writeLocal(SETTINGS_KEY, settings)
  },
  conv: {
    load: async () => readLocal<Conversation[]>(CONVERSATIONS_KEY, []),
    saveAll: async (conversations: Conversation[]) => writeLocal(CONVERSATIONS_KEY, conversations)
  },
  chat: {
    start: async () => undefined,
    abort: async () => undefined,
    onEvent: () => () => undefined
  },
  tts: {
    speak: async () => ({ fallback: true })
  },
  image: {
    generate: async () => ({ error: '浏览器预览模式下不可用' })
  },
  stt: {
    transcribe: async () => ({ error: '浏览器预览模式下不可用' })
  },
  models: {
    list: async () => ({ models: [] })
  },
  tools: {
    test: async (query: string) => ({
      ok: true,
      message: `预览模式：模拟搜索「${query}」`,
      hits: [
        { title: '示例搜索结果', url: 'https://example.com', snippet: '这是浏览器预览模式下的模拟数据。' }
      ]
    })
  },
  data: {
    export: async (payload: BackupPayload) => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'aurora-chat-backup.json'
      link.click()
      URL.revokeObjectURL(url)
      return { ok: true }
    },
    import: async () => ({ ok: false, error: '浏览器预览模式下请使用 Electron 客户端导入' })
  },
  openExternal: async (url: string) => {
    window.open(url, '_blank')
  }
}

export const hasNativeBridge = typeof window !== 'undefined' && Boolean(window.api)

export const api: AppApi = hasNativeBridge ? window.api : browserApi
