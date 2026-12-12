import type { ChatEvent, ChatMessage, ChatRequest, Settings, ToolStep, Usage } from '@shared/types'
import { loadSettings } from './store'
import { abortError } from './util'
import { streamOpenAI } from './providers/openai'
import { streamAnthropic } from './providers/anthropic'
import { buildAnthropicMessages, buildOpenAIMessages } from './convert'
import { executeTool, toolDefs } from './tools'

const controllers = new Map<string, AbortController>()
const MAX_ROUNDS = 5

export function abortChat(requestId: string): void {
  const controller = controllers.get(requestId)
  if (controller) {
    controller.abort()
    controllers.delete(requestId)
  }
}

function buildSystemPrompt(settings: Settings): string {
  return settings.systemPrompt.trim()
}

export function startChat(req: ChatRequest, emit: (event: ChatEvent) => void): void {
  const controller = new AbortController()
  controllers.set(req.requestId, controller)

  void run(req, controller.signal, emit)
    .then((usage) => {
      emit({ type: 'done', requestId: req.requestId, usage })
    })
    .catch((error: any) => {
      const aborted = error?.name === 'AbortError' || controller.signal.aborted
      if (aborted) emit({ type: 'done', requestId: req.requestId })
      else emit({ type: 'error', requestId: req.requestId, message: String(error?.message ?? error) })
    })
    .finally(() => {
      controllers.delete(req.requestId)
    })
}

async function run(
  req: ChatRequest,
  signal: AbortSignal,
  emit: (event: ChatEvent) => void
): Promise<Usage | undefined> {
  const settings = loadSettings()
  const model = settings.models.find((m) => m.id === req.modelId)
  if (!model) throw new Error('未找到当前模型，请先在设置中添加模型')
  const provider = settings.providers.find((p) => p.id === model.providerId)
  if (!provider) throw new Error('未找到该模型所属的供应商')
  if (!provider.apiKey) throw new Error(`${provider.name} 尚未配置 API Key`)

  const startedAt = Date.now()
  const useTools = req.webSearch
  const tools = useTools ? toolDefs : []
  const system = buildSystemPrompt(settings)
  const onText = (delta: string) => emit({ type: 'text', requestId: req.requestId, delta })

  let history: ChatMessage[] = req.messages
  let promptTokens = 0
  let completionTokens = 0

  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (signal.aborted) throw abortError()

    const result =
      provider.kind === 'openai'
        ? await streamOpenAI({
            baseUrl: provider.baseUrl,
            apiKey: provider.apiKey,
            model: model.model,
            messages: buildOpenAIMessages(system, history),
            tools,
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            thinking: settings.thinkingDepth,
            signal,
            onText
          })
        : await streamAnthropic({
            baseUrl: provider.baseUrl,
            apiKey: provider.apiKey,
            model: model.model,
            messages: buildAnthropicMessages(history),
            system,
            tools,
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            thinking: settings.thinkingDepth,
            signal,
            onText
          })

    promptTokens += result.usage.promptTokens
    completionTokens += result.usage.completionTokens

    if (result.toolCalls.length === 0) {
      const durationMs = Date.now() - startedAt
      const seconds = Math.max(durationMs / 1000, 0.001)
      return {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        durationMs,
        tokensPerSecond: completionTokens / seconds,
        estimated: promptTokens === 0 && completionTokens === 0
      }
    }

    const steps: ToolStep[] = []
    for (const call of result.toolCalls) {
      const args = call.args ?? {}
      emit({ type: 'tool-start', requestId: req.requestId, step: { id: call.id, name: call.name, args } })
      let output = ''
      let ok = true
      try {
        output = await executeTool(call.name, args, settings)
      } catch (error: any) {
        ok = false
        output = `工具执行失败：${String(error?.message ?? error)}`
      }
      const step: ToolStep = { id: call.id, name: call.name, args, result: output, ok }
      steps.push(step)
      emit({ type: 'tool-end', requestId: req.requestId, step })
    }

    history = [
      ...history,
      {
        id: `assistant_tool_${round}_${Date.now()}`,
        role: 'assistant',
        content: result.text,
        toolSteps: steps,
        createdAt: Date.now()
      }
    ]
  }

  return undefined
}
