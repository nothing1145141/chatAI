import type { Usage } from '@shared/types'

/** 粗略估算文本 token 数：中日韩字符约 1.15 token/字，其余约 4 字符/token */
export function estimateTokens(text: string): number {
  if (!text) return 0
  let cjk = 0
  let other = 0
  for (const char of text) {
    if (/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(char)) cjk += 1
    else other += 1
  }
  return Math.ceil(cjk * 1.15 + other / 4)
}

interface TokenMessage {
  content: string
  attachments?: Array<{ text?: string; kind: string }>
}

export function estimateMessageTokens(message: TokenMessage): number {
  let total = estimateTokens(message.content) + 4
  for (const file of message.attachments ?? []) {
    if (file.kind === 'image') total += 850
    else if (file.text) total += estimateTokens(file.text)
    else total += 120
  }
  return total
}

export function estimateMessagesTokens(messages: TokenMessage[]): number {
  return messages.reduce((total, message) => total + estimateMessageTokens(message), 0)
}

export function buildUsage(
  promptTokens: number,
  completionTokens: number,
  durationMs: number,
  estimated = false
): Usage {
  const prompt = Math.max(0, Math.round(promptTokens))
  const completion = Math.max(0, Math.round(completionTokens))
  const elapsed = Math.max(0, Math.round(durationMs))
  return {
    promptTokens: prompt,
    completionTokens: completion,
    totalTokens: prompt + completion,
    durationMs: elapsed,
    tokensPerSecond: elapsed > 0 ? completion / (elapsed / 1000) : 0,
    estimated
  }
}

export function formatExactTokens(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('zh-CN')
}

export function formatTokens(value: number): string {
  if (value < 1000) return String(Math.max(0, Math.round(value)))
  if (value < 1000000) return `${(value / 1000).toFixed(value < 10000 ? 1 : 0)}k`
  return `${(value / 1000000).toFixed(1)}M`
}

export const DEFAULT_CONTEXT_WINDOW = 128000
