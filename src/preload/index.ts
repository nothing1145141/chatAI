import { contextBridge, ipcRenderer } from 'electron'
import type { AppApi, BackupPayload, TranscribeInput } from '@shared/api'
import type { ChatEvent, ChatRequest, Conversation, Settings } from '@shared/types'

const api: AppApi = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get') as Promise<Settings>,
    save: (settings: Settings) => ipcRenderer.invoke('settings:save', settings) as Promise<void>
  },
  conv: {
    load: () => ipcRenderer.invoke('conv:load') as Promise<Conversation[]>,
    saveAll: (conversations: Conversation[]) =>
      ipcRenderer.invoke('conv:saveAll', conversations) as Promise<void>
  },
  chat: {
    start: (req: ChatRequest) => ipcRenderer.invoke('chat:start', req) as Promise<void>,
    abort: (requestId: string) => ipcRenderer.invoke('chat:abort', requestId) as Promise<void>,
    onEvent: (cb: (ev: ChatEvent) => void) => {
      const handler = (_event: unknown, ev: ChatEvent): void => cb(ev)
      ipcRenderer.on('chat:event', handler)
      return () => {
        ipcRenderer.removeListener('chat:event', handler)
      }
    }
  },
  tts: {
    speak: (text: string, modelId?: string) =>
      ipcRenderer.invoke('tts:speak', text, modelId) as Promise<{
        audio?: string
        fallback?: boolean
        error?: string
      }>
  },
  image: {
    generate: (prompt: string, modelId?: string) =>
      ipcRenderer.invoke('image:generate', prompt, modelId) as Promise<{ image?: string; error?: string }>
  },
  stt: {
    transcribe: (input: TranscribeInput) =>
      ipcRenderer.invoke('stt:transcribe', input) as Promise<{ text?: string; error?: string }>
  },
  models: {
    list: (providerId: string) =>
      ipcRenderer.invoke('models:list', providerId) as Promise<{ models?: string[]; error?: string }>
  },
  tools: {
    test: (query: string) =>
      ipcRenderer.invoke('tools:test', query) as Promise<{
        ok: boolean
        message: string
        hits: { title: string; url: string; snippet: string }[]
      }>
  },
  data: {
    export: (payload: BackupPayload) =>
      ipcRenderer.invoke('data:export', payload) as Promise<{ ok: boolean; path?: string; error?: string }>,
    import: () =>
      ipcRenderer.invoke('data:import') as Promise<{ ok: boolean; data?: BackupPayload; error?: string }>
  },
  openExternal: (url: string) => ipcRenderer.invoke('shell:open', url) as Promise<void>
}

contextBridge.exposeInMainWorld('api', api)
