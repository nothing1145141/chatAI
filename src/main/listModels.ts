import { loadSettings } from './store'
import { joinUrl, readError } from './util'

export async function listModels(providerId: string): Promise<{ models?: string[]; error?: string }> {
  const settings = loadSettings()
  const provider = settings.providers.find((p) => p.id === providerId)
  if (!provider) return { error: '未找到该供应商' }
  if (!provider.apiKey) return { error: '请先填写该供应商的 API Key' }

  const url = provider.kind === 'openai' ? joinUrl(provider.baseUrl, 'models') : joinUrl(provider.baseUrl, 'v1/models')
  const headers: Record<string, string> =
    provider.kind === 'openai'
      ? { authorization: `Bearer ${provider.apiKey}` }
      : { 'x-api-key': provider.apiKey, 'anthropic-version': '2023-06-01' }

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
  if (!res.ok) return { error: await readError(res) }

  const data = await res.json()
  const models: string[] = (data?.data ?? [])
    .map((item: any) => (typeof item?.id === 'string' ? item.id : ''))
    .filter((id: string) => id.length > 0)
    .sort()

  return { models }
}
