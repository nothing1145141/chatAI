import type { SearchConfig, Settings } from '@shared/types'
import type { SearchHit } from '@shared/api'

export interface ToolDef {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, unknown>
    required?: string[]
  }
}

export const toolDefs: ToolDef[] = [
  {
    name: 'web_search',
    description:
      '在互联网上搜索信息，返回标题、链接与摘要。当问题涉及实时信息、新闻、价格、版本号、人物近况，或你不确定的事实时，先调用它。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '搜索关键词，尽量具体' },
        max_results: { type: 'number', description: '返回条数，1-10，默认 5' }
      },
      required: ['query']
    }
  },
  {
    name: 'read_url',
    description:
      '抓取指定网页并返回正文纯文本。当搜索摘要不足以回答问题、或用户直接给出链接时使用。',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '完整的 http/https 链接' }
      },
      required: ['url']
    }
  }
]

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  middot: '·',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  times: '×',
  divide: '÷',
  euro: '€',
  pound: '£',
  yen: '¥',
  sect: '§',
  para: '¶'
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeChar(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeChar(parseInt(dec, 10)))
    .replace(/&([a-zA-Z]+);/g, (all, name: string) => ENTITIES[name] ?? all)
}

function safeChar(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return ''
  try {
    return String.fromCodePoint(code)
  } catch {
    return ''
  }
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function htmlToText(html: string): string {
  let text = html.replace(/<!--[\s\S]*?-->/g, ' ')
  text = text.replace(/<(script|style|noscript|svg|iframe|template|head)\b[\s\S]*?<\/\1>/gi, ' ')
  text = text.replace(/<\/(p|div|section|article|li|tr|h[1-6]|blockquote|pre|table|ul|ol)>/gi, '\n')
  text = text.replace(/<br\s*\/?>/gi, '\n')
  text = text.replace(/<li\b[^>]*>/gi, '· ')
  text = text.replace(/<[^>]+>/g, ' ')
  text = decodeEntities(text)
  return text
    .replace(/\r/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function httpGet(url: string, headers: Record<string, string> = {}, timeoutMs = 20000): Promise<string> {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8', ...headers },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`)
  return await res.text()
}

async function httpJson(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
  timeoutMs = 20000
): Promise<any> {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    headers: { 'user-agent': UA, accept: 'application/json', ...(init.headers ?? {}) },
    body: init.body,
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status}${detail ? `：${detail.slice(0, 200)}` : ''}`)
  }
  return await res.json()
}

function normalizeDdgUrl(href: string): string {
  let url = href
  if (url.startsWith('//')) url = 'https:' + url
  if (!/^https?:\/\//i.test(url)) return url
  try {
    const parsed = new URL(url)
    if (parsed.hostname.endsWith('duckduckgo.com') && parsed.pathname.startsWith('/l/')) {
      const target = parsed.searchParams.get('uddg')
      if (target) return decodeURIComponent(target)
    }
    return parsed.toString()
  } catch {
    return url
  }
}

function parseDdg(html: string, linkClass: string, snippetClass: string, limit: number): SearchHit[] {
  const links: { url: string; title: string; index: number }[] = []
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/g
  let m: RegExpExecArray | null
  while ((m = anchorRe.exec(html)) !== null) {
    const attrs = m[1]
    if (!attrs.includes(linkClass)) continue
    const href = /href=["']([^"']+)["']/.exec(attrs)?.[1]
    if (!href || href.startsWith('#')) continue
    const title = stripTags(m[2])
    if (!title) continue
    links.push({ url: normalizeDdgUrl(href), title, index: m.index })
  }

  const snippets: { text: string; index: number }[] = []
  const snippetRe = new RegExp(
    `<[a-z]+\\b[^>]*${snippetClass}[^>]*>([\\s\\S]*?)</(?:a|div|td|span|p)>`,
    'gi'
  )
  while ((m = snippetRe.exec(html)) !== null) {
    snippets.push({ text: stripTags(m[1]), index: m.index })
  }

  const hits: SearchHit[] = []
  const used = new Set<number>()
  for (const link of links) {
    if (hits.length >= limit) break
    const snippet = snippets.find((s) => s.index > link.index && !used.has(s.index))
    if (snippet) used.add(snippet.index)
    hits.push({ title: link.title, url: link.url, snippet: snippet?.text ?? '' })
  }
  return hits
}

async function searchDuckDuckGo(query: string, limit: number): Promise<SearchHit[]> {
  const q = encodeURIComponent(query)
  const html = await httpGet(`https://html.duckduckgo.com/html/?q=${q}&kl=cn-zh`)
  let hits = parseDdg(html, 'result__a', 'result__snippet', limit)
  if (hits.length === 0) {
    const lite = await httpGet(`https://lite.duckduckgo.com/lite/?q=${q}`)
    hits = parseDdg(lite, 'result-link', 'result-snippet', limit)
  }
  if (hits.length === 0) throw new Error('未解析到搜索结果（可能被限流），可在设置里改用 Tavily / Serper 等带 Key 的服务')
  return hits
}

async function searchTavily(cfg: SearchConfig, query: string, limit: number): Promise<SearchHit[]> {
  if (!cfg.tavilyApiKey) throw new Error('未填写 Tavily API Key')
  const data = await httpJson('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ api_key: cfg.tavilyApiKey, query, max_results: limit, search_depth: 'basic' })
  })
  return (data?.results ?? []).map((r: any) => ({
    title: r.title ?? r.url ?? '',
    url: r.url ?? '',
    snippet: r.content ?? ''
  }))
}

async function searchSerper(cfg: SearchConfig, query: string, limit: number): Promise<SearchHit[]> {
  if (!cfg.serperApiKey) throw new Error('未填写 Serper API Key')
  const data = await httpJson('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-API-KEY': cfg.serperApiKey },
    body: JSON.stringify({ q: query, num: limit })
  })
  return (data?.organic ?? []).map((r: any) => ({
    title: r.title ?? '',
    url: r.link ?? '',
    snippet: r.snippet ?? ''
  }))
}

async function searchBing(cfg: SearchConfig, query: string, limit: number): Promise<SearchHit[]> {
  if (!cfg.bingApiKey) throw new Error('未填写 Bing Search API Key')
  const url = `https://api.bing.microsoft.com/v7.0/search?q=${encodeURIComponent(query)}&count=${limit}&mkt=zh-CN`
  const data = await httpJson(url, { headers: { 'Ocp-Apim-Subscription-Key': cfg.bingApiKey } })
  return (data?.webPages?.value ?? []).map((r: any) => ({
    title: r.name ?? '',
    url: r.url ?? '',
    snippet: r.snippet ?? ''
  }))
}

async function searchBrave(cfg: SearchConfig, query: string, limit: number): Promise<SearchHit[]> {
  if (!cfg.braveApiKey) throw new Error('未填写 Brave Search API Key')
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${limit}`
  const data = await httpJson(url, { headers: { 'X-Subscription-Token': cfg.braveApiKey } })
  return (data?.web?.results ?? []).map((r: any) => ({
    title: r.title ?? '',
    url: r.url ?? '',
    snippet: r.description ?? ''
  }))
}

async function searchSearxng(cfg: SearchConfig, query: string, limit: number): Promise<SearchHit[]> {
  if (!cfg.searxngUrl) throw new Error('未填写 SearXNG 实例地址')
  const base = cfg.searxngUrl.replace(/\/+$/, '')
  const url = `${base}/search?q=${encodeURIComponent(query)}&format=json`
  const data = await httpJson(url)
  return (data?.results ?? []).slice(0, limit).map((r: any) => ({
    title: r.title ?? '',
    url: r.url ?? '',
    snippet: r.content ?? ''
  }))
}

export async function searchWeb(query: string, cfg: SearchConfig, limit?: number): Promise<SearchHit[]> {
  const count = Math.max(1, Math.min(10, limit ?? cfg.maxResults ?? 5))
  switch (cfg.provider) {
    case 'tavily':
      return searchTavily(cfg, query, count)
    case 'serper':
      return searchSerper(cfg, query, count)
    case 'bing':
      return searchBing(cfg, query, count)
    case 'brave':
      return searchBrave(cfg, query, count)
    case 'searxng':
      return searchSearxng(cfg, query, count)
    case 'duckduckgo':
    default:
      return searchDuckDuckGo(query, count)
  }
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === 'localhost' || host === '0.0.0.0' || host === '[::1]' || host === '::1') return true
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true
  if (/^169\.254\./.test(host)) return true
  return false
}

export async function readUrl(rawUrl: string, maxChars = 20000): Promise<string> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error(`链接格式不正确：${rawUrl}`)
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error('仅支持 http/https 链接')
  if (isPrivateHost(parsed.hostname)) throw new Error('出于安全原因，不允许访问内网地址')

  const res = await fetch(parsed.toString(), {
    headers: {
      'user-agent': UA,
      'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5'
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000)
  })
  if (!res.ok) throw new Error(`抓取失败 HTTP ${res.status} ${res.statusText}`)

  const contentType = res.headers.get('content-type') ?? ''
  const body = await res.text()

  if (contentType.includes('application/json')) {
    return `链接：${parsed.toString()}\n内容类型：JSON\n\n${body.slice(0, maxChars)}`
  }
  if (contentType.includes('application/pdf')) {
    return `链接：${parsed.toString()}\n该链接是 PDF 文件，无法直接提取正文。请依赖搜索摘要或改用 HTML 页面。`
  }
  if (!contentType.includes('html') && !contentType.includes('xml')) {
    return `链接：${parsed.toString()}\n内容类型：${contentType || '未知'}\n\n${body.slice(0, maxChars)}`
  }

  const title = decodeEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1]?.trim() ?? '')
  const article = /<article\b[\s\S]*?<\/article>/i.exec(body)?.[0] ?? /<main\b[\s\S]*?<\/main>/i.exec(body)?.[0]
  let text = htmlToText(article ?? body)
  if (text.length < 200) text = htmlToText(body)

  const clipped = text.length > maxChars ? text.slice(0, maxChars) + '\n\n……（内容过长，已截断）' : text
  return `标题：${title || '(无标题)'}\n链接：${parsed.toString()}\n\n${clipped}`
}

function formatHits(hits: SearchHit[]): string {
  if (hits.length === 0) return '没有搜索到结果。'
  const lines = hits.map((h, i) => `${i + 1}. ${h.title}\n   ${h.url}\n   ${h.snippet.replace(/\s+/g, ' ').slice(0, 400)}`)
  return `搜索结果如下（如需细节可用 read_url 打开链接）：\n\n${lines.join('\n\n')}`
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  settings: Settings
): Promise<string> {
  if (name === 'web_search') {
    const query = String(args.query ?? '').trim()
    if (!query) throw new Error('query 不能为空')
    const limit = typeof args.max_results === 'number' ? args.max_results : undefined
    const hits = await searchWeb(query, settings.search, limit)
    return formatHits(hits)
  }
  if (name === 'read_url') {
    const url = String(args.url ?? '').trim()
    if (!url) throw new Error('url 不能为空')
    return await readUrl(url)
  }
  return `未知工具：${name}`
}
