import type { ChatMessage } from '@shared/types'

function parseDataUrl(url: string): { mediaType: string; data: string } | null {
  const match = /^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.*)$/s.exec(url)
  if (!match) return null
  return { mediaType: match[1] || 'image/png', data: match[2] }
}

/** 把文档正文、音频说明拼进用户消息的文本里 */
function withAttachments(message: ChatMessage): string {
  const parts: string[] = []
  if (message.content.trim()) parts.push(message.content)
  for (const file of message.attachments ?? []) {
    if (file.kind === 'document' && file.text) {
      parts.push(`【文档：${file.name}】\n${file.text.slice(0, 12000)}`)
    } else if (file.kind === 'audio') {
      parts.push(`【音频附件：${file.name}】（由语音转写生成内容）`)
    }
  }
  return parts.join('\n\n')
}

function imageSources(message: ChatMessage): string[] {
  const fromAttachments = (message.attachments ?? [])
    .filter((file) => file.kind === 'image' && file.dataUrl)
    .map((file) => file.dataUrl as string)
  return [...fromAttachments, ...(message.images ?? [])]
}

export function buildOpenAIMessages(system: string, messages: ChatMessage[]): unknown[] {
  const out: any[] = []
  if (system.trim()) out.push({ role: 'system', content: system })

  for (const message of messages) {
    if (message.role === 'user') {
      const images = imageSources(message)
      const text = withAttachments(message)
      if (images.length > 0) {
        const parts: any[] = []
        if (text.trim()) parts.push({ type: 'text', text })
        for (const image of images) parts.push({ type: 'image_url', image_url: { url: image } })
        out.push({ role: 'user', content: parts })
      } else {
        out.push({ role: 'user', content: text })
      }
      continue
    }

    const steps = message.toolSteps ?? []
    const assistant: any = { role: 'assistant', content: message.content || null }
    if (steps.length > 0) {
      assistant.tool_calls = steps.map((step) => ({
        id: step.id,
        type: 'function',
        function: { name: step.name, arguments: JSON.stringify(step.args ?? {}) }
      }))
    }
    out.push(assistant)
    for (const step of steps) {
      out.push({ role: 'tool', tool_call_id: step.id, content: step.result })
    }
  }

  return out
}

export function buildAnthropicMessages(messages: ChatMessage[]): unknown[] {
  const out: { role: 'user' | 'assistant'; content: any[] }[] = []
  const push = (role: 'user' | 'assistant', blocks: any[]): void => {
    if (blocks.length === 0) return
    const last = out[out.length - 1]
    if (last && last.role === role) last.content.push(...blocks)
    else out.push({ role, content: blocks })
  }

  for (const message of messages) {
    if (message.role === 'user') {
      const blocks: any[] = []
      for (const image of imageSources(message)) {
        const parsed = parseDataUrl(image)
        if (parsed) {
          blocks.push({
            type: 'image',
            source: { type: 'base64', media_type: parsed.mediaType, data: parsed.data }
          })
        }
      }
      const text = withAttachments(message)
      if (text.trim()) blocks.push({ type: 'text', text })
      push('user', blocks)
      continue
    }

    const steps = message.toolSteps ?? []
    const blocks: any[] = []
    if (message.content.trim()) blocks.push({ type: 'text', text: message.content })
    for (const step of steps) {
      blocks.push({ type: 'tool_use', id: step.id, name: step.name, input: step.args ?? {} })
    }
    push('assistant', blocks)
    if (steps.length > 0) {
      push(
        'user',
        steps.map((step) => ({
          type: 'tool_result',
          tool_use_id: step.id,
          content: step.result || '（空）'
        }))
      )
    }
  }

  return out
}
