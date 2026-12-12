import type { ThinkingDepth } from '@shared/types'
import type { ToolDef } from '../tools'
import { joinUrl, readError } from '../util'

export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface ProviderStreamOpts {
  baseUrl: string
  apiKey: string
  model: string
  messages: unknown[]
  system?: string
  tools: ToolDef[]
  temperature: number
  maxTokens?: number | null
  thinking?: ThinkingDepth
  signal: AbortSignal
  onText: (delta: string) => void
}

export interface ProviderStreamResult {
  text: string
  toolCalls: ToolCall[]
  usage: { promptTokens: number; completionTokens: number }
}

export async function streamOpenAI(o: ProviderStreamOpts): Promise<ProviderStreamResult> {
  const body: Record<string, unknown> = {
    model: o.model,
    messages: o.messages,
    stream: true,
    stream_options: { include_usage: true }
  }
  if (o.temperature >= 0) body.temperature = o.temperature
  if (typeof o.maxTokens === 'number' && o.maxTokens > 0) body.max_tokens = o.maxTokens
  if (o.thinking && o.thinking !== 'off') body.reasoning_effort = o.thinking
  if (o.tools.length > 0) {
    body.tools = o.tools.map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: t.parameters }
    }))
  }

  const res = await fetch(joinUrl(o.baseUrl, 'chat/completions'), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${o.apiKey}`
    },
    body: JSON.stringify(body),
    signal: o.signal
  })

  if (!res.ok || !res.body) throw new Error(await readError(res))

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let usage = { promptTokens: 0, completionTokens: 0 }
  const calls = new Map<number, { id: string; name: string; args: string }>()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const raw of lines) {
      const line = raw.trim()
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === '[DONE]') continue
      let json: any
      try {
        json = JSON.parse(payload)
      } catch {
        continue
      }
      if (json.error) throw new Error(json.error?.message ?? '接口返回错误')
      if (json.usage) {
        usage = {
          promptTokens: Number(json.usage.prompt_tokens ?? 0),
          completionTokens: Number(json.usage.completion_tokens ?? 0)
        }
      }
      const choice = json.choices?.[0]
      const delta = choice?.delta
      if (!delta) continue
      if (typeof delta.content === 'string' && delta.content) {
        text += delta.content
        o.onText(delta.content)
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls) {
          const index = typeof tc.index === 'number' ? tc.index : 0
          const entry = calls.get(index) ?? { id: '', name: '', args: '' }
          if (tc.id) entry.id = tc.id
          if (tc.function?.name) entry.name = tc.function.name
          if (tc.function?.arguments) entry.args += tc.function.arguments
          calls.set(index, entry)
        }
      }
    }
  }

  const toolCalls: ToolCall[] = []
  for (const [index, entry] of [...calls.entries()].sort((a, b) => a[0] - b[0])) {
    if (!entry.name) continue
    toolCalls.push({
      id: entry.id || `call_${index}_${Date.now()}`,
      name: entry.name,
      args: safeParseArgs(entry.args)
    })
  }

  return { text, toolCalls, usage }
}

export function safeParseArgs(raw: string): Record<string, unknown> {
  if (!raw || !raw.trim()) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
