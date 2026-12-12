import type { ModelCapability, Settings } from '@shared/types'
import { loadSettings } from './store'
import { joinUrl, readError } from './util'

const MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  opus: 'audio/ogg',
  aac: 'audio/aac',
  flac: 'audio/flac'
}

function resolve(settings: Settings, modelId: string | undefined, capability: ModelCapability) {
  const model =
    settings.models.find((m) => m.id === modelId) ??
    settings.models.find((m) => m.capability === capability)
  if (!model) return null
  const provider = settings.providers.find((p) => p.id === model.providerId)
  if (!provider) return null
  return { model, provider }
}

export async function speak(
  text: string,
  modelId?: string
): Promise<{ audio?: string; fallback?: boolean; error?: string }> {
  const settings = loadSettings()
  const target = resolve(settings, modelId, 'tts')
  if (!target) return { fallback: true }
  if (!target.provider.apiKey) return { fallback: true }

  const input = text.replace(/\s+/g, ' ').slice(0, 4000).trim()
  if (!input) return { error: '没有可朗读的文本' }

  const res = await fetch(joinUrl(target.provider.baseUrl, 'audio/speech'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${target.provider.apiKey}` },
    body: JSON.stringify({
      model: target.model.model,
      voice: settings.tts.voice || 'alloy',
      input,
      response_format: settings.tts.format || 'mp3'
    }),
    signal: AbortSignal.timeout(60000)
  })

  if (!res.ok) return { error: await readError(res) }

  const buffer = Buffer.from(await res.arrayBuffer())
  return { audio: `data:${MIME[settings.tts.format] ?? 'audio/mpeg'};base64,${buffer.toString('base64')}` }
}

export async function generateImage(
  prompt: string,
  modelId?: string
): Promise<{ image?: string; error?: string }> {
  const settings = loadSettings()
  const target = resolve(settings, modelId, 'image')
  if (!target) return { error: '尚未配置生图模型' }
  if (!target.provider.apiKey) return { error: '该生图模型所属供应商尚未配置 API Key' }

  const res = await fetch(joinUrl(target.provider.baseUrl, 'images/generations'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${target.provider.apiKey}` },
    body: JSON.stringify({
      model: target.model.model,
      prompt: prompt.trim(),
      n: 1,
      size: settings.image.size || '1024x1024'
    }),
    signal: AbortSignal.timeout(180000)
  })

  if (!res.ok) return { error: await readError(res) }

  const data = await res.json()
  const first = data?.data?.[0]
  if (!first) return { error: '接口没有返回图片数据' }

  if (typeof first.b64_json === 'string' && first.b64_json) {
    return { image: `data:image/png;base64,${first.b64_json}` }
  }
  if (typeof first.url === 'string' && first.url) {
    try {
      const imageRes = await fetch(first.url, { signal: AbortSignal.timeout(60000) })
      if (imageRes.ok) {
        const contentType = imageRes.headers.get('content-type') ?? 'image/png'
        const buffer = Buffer.from(await imageRes.arrayBuffer())
        return { image: `data:${contentType};base64,${buffer.toString('base64')}` }
      }
    } catch {
      /* 直接返回原始链接 */
    }
    return { image: first.url }
  }
  return { error: '接口返回的图片字段无法识别' }
}

export async function transcribe(input: {
  name: string
  mime: string
  dataUrl: string
}): Promise<{ text?: string; error?: string }> {
  const settings = loadSettings()
  const target = resolve(settings, undefined, 'tts')
  const sttModel = settings.models.find((m) => m.capability === 'chat' && /whisper|transcribe/i.test(m.model))
  const model = sttModel ?? target?.model
  if (!model) return { error: '尚未配置语音转写模型' }
  const provider = settings.providers.find((p) => p.id === model.providerId)
  if (!provider?.apiKey) return { error: '语音转写需要配置供应商 API Key' }

  const base64 = input.dataUrl.split(',').pop() ?? ''
  const buffer = Buffer.from(base64, 'base64')
  const form = new FormData()
  form.append('model', model.model)
  form.append('file', new Blob([buffer], { type: input.mime || 'audio/webm' }), input.name || 'audio.webm')

  const res = await fetch(joinUrl(provider.baseUrl, 'audio/transcriptions'), {
    method: 'POST',
    headers: { authorization: `Bearer ${provider.apiKey}` },
    body: form,
    signal: AbortSignal.timeout(180000)
  })

  if (!res.ok) return { error: await readError(res) }
  const data = await res.json()
  return { text: String(data?.text ?? '') }
}
