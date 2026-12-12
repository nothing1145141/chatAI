import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { Conversation, Settings } from '@shared/types'

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json')
const conversationsPath = () => path.join(app.getPath('userData'), 'conversations.json')

export function defaultSettings(): Settings {
  return {
    theme: 'light',
    language: 'zh',
    zoom: 1,
    providers: [],
    models: [],
    defaultTextModelId: null,
    defaultImageModelId: null,
    defaultVoiceModelId: null,
    systemPrompt: '',
    temperature: 0.7,
    maxTokens: null,
    thinkingDepth: 'off',
    streaming: true,
    search: {
      provider: 'duckduckgo',
      maxResults: 5,
      tavilyApiKey: '',
      serperApiKey: '',
      bingApiKey: '',
      braveApiKey: '',
      searxngUrl: ''
    },
    webSearchEnabled: false,
    tts: {
      voice: 'alloy',
      format: 'mp3',
      browserFallback: true
    },
    image: {
      size: '1024x1024'
    }
  }
}

function readJson(file: string): unknown {
  try {
    if (!fs.existsSync(file)) return null
    return JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch {
    return null
  }
}

function writeJson(file: string, data: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8')
}

function mergeSettings(base: Settings, patch: unknown): Settings {
  if (!patch || typeof patch !== 'object') return base
  const src = patch as Record<string, unknown>
  const out: Record<string, unknown> = { ...(base as unknown as Record<string, unknown>) }
  for (const key of Object.keys(base)) {
    const patchValue = src[key]
    if (patchValue === undefined) continue
    const baseValue = (base as unknown as Record<string, unknown>)[key]
    const isPlainObject = baseValue !== null && typeof baseValue === 'object' && !Array.isArray(baseValue)
    if (isPlainObject && patchValue !== null && typeof patchValue === 'object' && !Array.isArray(patchValue)) {
      out[key] = { ...(baseValue as object), ...(patchValue as object) }
    } else {
      out[key] = patchValue
    }
  }
  return out as unknown as Settings
}

let cachedSettings: Settings | null = null

export function loadSettings(): Settings {
  if (!cachedSettings) {
    cachedSettings = mergeSettings(defaultSettings(), readJson(settingsPath()))
  }
  return cachedSettings
}

export function saveSettings(settings: Settings): Settings {
  cachedSettings = mergeSettings(defaultSettings(), settings)
  writeJson(settingsPath(), cachedSettings)
  return cachedSettings
}

export function loadConversations(): Conversation[] {
  const raw = readJson(conversationsPath())
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (item): item is Conversation => !!item && typeof item === 'object' && typeof (item as Conversation).id === 'string'
  )
}

export function saveConversations(list: Conversation[]): void {
  writeJson(conversationsPath(), list)
}

export function exportPayload(): { settings: Settings; conversations: Conversation[] } {
  return { settings: loadSettings(), conversations: loadConversations() }
}
