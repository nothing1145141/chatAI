import { joinUrl, readError } from '../util'
import { safeParseArgs, type ProviderStreamOpts, type ProviderStreamResult, type ToolCall } from './openai'

export async function streamAnthropic(o: ProviderStreamOpts): Promise<ProviderStreamResult> {
  const thinking = o.thinking && o.thinking !== 'off' ? o.thinking : null
  const budget = thinking === 'low' ? 1024 : thinking === 'medium' ? 2048 : 4096
  const maxTokens =
    typeof o.maxTokens === 'number' && o.maxTokens > 0
      ? Math.max(o.maxTokens, thinking ? budget + 1024 : 0)
      : thinking
        ? budget + 8192
        : 16000

  const body: Record<string, unknown> = {
    model: o.model,
    max_tokens: maxTokens,
    stream: true,
    messages: o.messages
  }
  if (thinking) body.thinking = { type: 'enabled', budget_tokens: budget }
  if (o.system) body.system = o.system
  if (o.temperature >= 0) body.temperature = o.temperature
  if (o.tools.length > 0) {
    body.tools = o.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters
    }))
  }

  const res = await fetch(joinUrl(o.baseUrl, 'v1/messages'), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': o.apiKey,
      'anthropic-version': '2023-06-01'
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
  const blocks = new Map<number, { id: string; name: string; json: string }>()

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

      if (json.type === 'error') throw new Error(json.error?.message ?? 'Anthropic 返回错误')

      if (json.type === 'message_start' && json.message?.usage) {
        usage.promptTokens = Number(json.message.usage.input_tokens ?? 0)
        usage.completionTokens = Number(json.message.usage.output_tokens ?? 0)
      } else if (json.type === 'message_delta' && json.usage) {
        if (typeof json.usage.output_tokens === 'number') usage.completionTokens = json.usage.output_tokens
        if (typeof json.usage.input_tokens === 'number') usage.promptTokens = json.usage.input_tokens
      }

      if (json.type === 'content_block_start' && json.content_block?.type === 'tool_use') {
        blocks.set(json.index, {
          id: json.content_block.id ?? '',
          name: json.content_block.name ?? '',
          json: ''
        })
      } else if (json.type === 'content_block_delta') {
        const delta = json.delta
        if (delta?.type === 'text_delta' && delta.text) {
          text += delta.text
          o.onText(delta.text)
        } else if (delta?.type === 'input_json_delta') {
          const entry = blocks.get(json.index)
          if (entry) entry.json += delta.partial_json ?? ''
        }
      }
    }
  }

  const toolCalls: ToolCall[] = []
  for (const [index, block] of [...blocks.entries()].sort((a, b) => a[0] - b[0])) {
    if (!block.name) continue
    toolCalls.push({
      id: block.id || `toolu_${index}_${Date.now()}`,
      name: block.name,
      args: safeParseArgs(block.json)
    })
  }

  return { text, toolCalls, usage }
}
