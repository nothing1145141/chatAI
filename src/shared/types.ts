export type ThemeMode = 'light' | 'dark' | 'system'
export type ProviderKind = 'openai' | 'anthropic'
export type ModelCapability = 'chat' | 'vision' | 'image' | 'tts'
export type ChatMode = 'text' | 'image' | 'voice'
export type ThinkingDepth = 'off' | 'low' | 'medium' | 'high'
export type AttachmentKind = 'image' | 'document' | 'audio'

export interface Provider {
  id: string
  name: string
  kind: ProviderKind
  baseUrl: string
  apiKey: string
  /** 默认启用；停用后其模型不会出现在模型选择器中 */
  enabled?: boolean
}

export interface ModelEntry {
  id: string
  label: string
  providerId: string
  model: string
  capability: ModelCapability
  description?: string
  /** 上下文窗口大小，用于界面上的占用比例展示 */
  contextWindow?: number
}

/** 单次回答的用量统计 */
export interface Usage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
  durationMs: number
  tokensPerSecond: number
  /** true 表示供应商未返回用量，以下数字由本地估算 */
  estimated?: boolean
}

export interface Attachment {
  id: string
  kind: AttachmentKind
  name: string
  mime: string
  size: number
  /** 图片使用 data URL */
  dataUrl?: string
  /** 文档提取出的纯文本 */
  text?: string
}

export type SearchProvider = 'duckduckgo' | 'tavily' | 'serper' | 'bing' | 'brave' | 'searxng'

export interface SearchConfig {
  provider: SearchProvider
  maxResults: number
  tavilyApiKey: string
  serperApiKey: string
  bingApiKey: string
  braveApiKey: string
  searxngUrl: string
}

export interface MediaConfig {
  baseUrl: string
  apiKey: string
  model: string
}

export interface TtsConfig {
  voice: string
  format: 'mp3' | 'wav' | 'opus' | 'aac' | 'flac'
  browserFallback: boolean
}

export interface ImageConfig {
  size: string
}

export interface Settings {
  theme: ThemeMode
  language: 'zh' | 'en'
  zoom: number
  providers: Provider[]
  models: ModelEntry[]
  defaultTextModelId: string | null
  defaultImageModelId: string | null
  defaultVoiceModelId: string | null
  systemPrompt: string
  temperature: number
  /** null 表示不限制最大输出长度 */
  maxTokens: number | null
  thinkingDepth: ThinkingDepth
  streaming: boolean
  search: SearchConfig
  webSearchEnabled: boolean
  tts: TtsConfig
  image: ImageConfig
}

export interface ToolStep {
  id: string
  name: string
  args: Record<string, unknown>
  result: string
  ok: boolean
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  attachments?: Attachment[]
  toolSteps?: ToolStep[]
  modelLabel?: string
  error?: string
  /** 由模型生成的图片（data URL 或 http 链接） */
  images?: string[]
  usage?: Usage
  createdAt: number
}

export interface Conversation {
  id: string
  title: string
  mode: ChatMode
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  modelId: string | null
  favorite?: boolean
}

export interface ChatRequest {
  requestId: string
  messages: ChatMessage[]
  modelId: string
  webSearch: boolean
}

export type ChatEvent =
  | { type: 'text'; requestId: string; delta: string }
  | { type: 'tool-start'; requestId: string; step: { id: string; name: string; args: Record<string, unknown> } }
  | { type: 'tool-end'; requestId: string; step: ToolStep }
  | { type: 'done'; requestId: string; usage?: Usage }
  | { type: 'error'; requestId: string; message: string }
