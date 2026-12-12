import type { ModelCapability } from '@shared/types'

/** 根据模型 ID 粗略推断用途，减少手动配置 */
export function inferCapability(modelId: string): ModelCapability {
  const id = modelId.toLowerCase()
  if (/(dall-e|gpt-image|imagen|flux|stable-diffusion|midjourney|seedream|kolors)/.test(id)) return 'image'
  if (/(whisper|transcribe|tts|speech|audio-preview)/.test(id)) return 'tts'
  // 仅把明确的多模态视觉模型归为「视觉」，主流对话模型统一按对话处理
  if (/(vision|-vl\b|vl-|llava|pixtral|internvl|qwen.*vl|glm-4v|minicpm-v)/.test(id)) return 'vision'
  return 'chat'
}

/** 推断模型是否支持思考/推理强度参数 */
export function supportsThinking(modelId: string): boolean {
  return /(^o[134](?![0-9])|-o[134]|gpt-5|reason|think|deepseek-r|qwq|qvq|magistral|gemini-2\.5|claude-(opus-4|sonnet-4))/.test(
    modelId.toLowerCase()
  )
}

/** 从模型名推断上下文窗口，无法判断时返回 undefined（表示按最大值处理） */
export function inferContextWindow(modelId: string): number | undefined {
  const id = modelId.toLowerCase()
  if (/gemini-1\.5/.test(id)) return 2000000
  if (/gemini/.test(id)) return 1000000
  if (/(claude|gpt-4\.1|gpt-5)/.test(id)) return 200000
  if (/gpt-4o|gpt-4-turbo/.test(id)) return 128000
  if (/deepseek|qwen|glm|kimi|moonshot/.test(id)) return 128000
  if (/gpt-3\.5/.test(id)) return 16000
  return undefined
}
