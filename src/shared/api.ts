import type {
  ChatEvent,
  ChatRequest,
  Conversation,
  Settings
} from './types'

export interface SearchHit {
  title: string
  url: string
  snippet: string
}

export interface SearchTestResult {
  ok: boolean
  message: string
  hits: SearchHit[]
}

export interface TranscribeInput {
  name: string
  mime: string
  dataUrl: string
}

export interface BackupPayload {
  version: number
  exportedAt: string
  settings: Settings
  conversations: Conversation[]
}

export interface AppApi {
  settings: {
    get(): Promise<Settings>
    save(settings: Settings): Promise<void>
  }
  conv: {
    load(): Promise<Conversation[]>
    saveAll(conversations: Conversation[]): Promise<void>
  }
  chat: {
    start(req: ChatRequest): Promise<void>
    abort(requestId: string): Promise<void>
    onEvent(cb: (ev: ChatEvent) => void): () => void
  }
  tts: {
    speak(text: string, modelId?: string): Promise<{ audio?: string; fallback?: boolean; error?: string }>
  }
  image: {
    generate(prompt: string, modelId?: string): Promise<{ image?: string; error?: string }>
  }
  stt: {
    transcribe(input: TranscribeInput): Promise<{ text?: string; error?: string }>
  }
  models: {
    list(providerId: string): Promise<{ models?: string[]; error?: string }>
  }
  tools: {
    test(query: string): Promise<SearchTestResult>
  }
  data: {
    export(payload: BackupPayload): Promise<{ ok: boolean; path?: string; error?: string }>
    import(): Promise<{ ok: boolean; data?: BackupPayload; error?: string }>
  }
  openExternal(url: string): Promise<void>
}
