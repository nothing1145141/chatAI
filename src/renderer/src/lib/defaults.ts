import type { Settings } from '@shared/types'

/** 渲染层兜底默认值（仅在无法访问主进程时使用，例如浏览器预览）。
 *  与主进程一致：不预置任何供应商与模型，全部由用户自行添加。 */
export const fallbackSettings: Settings = {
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
  tts: { voice: 'alloy', format: 'mp3', browserFallback: true },
  image: { size: '1024x1024' }
}
