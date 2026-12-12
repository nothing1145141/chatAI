import type { Attachment, ChatMode, Conversation } from '@shared/types'

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function uid(prefix = ''): string {
  return prefix + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4)
}

export function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  if (date.toDateString() === now.toDateString()) return `${hh}:${mm}`
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}/${date.getDate()}`
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}

export function titleFrom(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return '新对话'
  return clean.length > 22 ? `${clean.slice(0, 22)}…` : clean
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

export interface ConversationGroup {
  key: string
  label: string
  items: Conversation[]
}

export function groupConversations(conversations: Conversation[]): ConversationGroup[] {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const day = 86400000

  const groups: ConversationGroup[] = [
    { key: 'favorite', label: '收藏', items: [] },
    { key: 'today', label: '今天', items: [] },
    { key: 'yesterday', label: '昨天', items: [] },
    { key: 'week', label: '最近 7 天', items: [] },
    { key: 'older', label: '更早', items: [] }
  ]

  for (const conv of [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)) {
    if (conv.favorite) {
      groups[0].items.push(conv)
      continue
    }
    if (conv.updatedAt >= startOfToday) groups[1].items.push(conv)
    else if (conv.updatedAt >= startOfToday - day) groups[2].items.push(conv)
    else if (conv.updatedAt >= startOfToday - 6 * day) groups[3].items.push(conv)
    else groups[4].items.push(conv)
  }

  return groups.filter((group) => group.items.length > 0)
}

/** 压缩图片并返回 data URL */
export function compressImage(file: File, maxSize = 1280, quality = 0.86): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const source = String(reader.result)
      const image = new Image()
      image.onerror = () => resolve(source)
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
        if (scale >= 1 && file.size < 1.2 * 1024 * 1024) {
          resolve(source)
          return
        }
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(source)
          return
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        try {
          resolve(canvas.toDataURL('image/jpeg', quality))
        } catch {
          resolve(source)
        }
      }
      image.src = source
    }
    reader.readAsDataURL(file)
  })
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

const TEXT_EXTENSIONS = [
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'tsv',
  'log',
  'yml',
  'yaml',
  'ts',
  'tsx',
  'js',
  'jsx',
  'py',
  'java',
  'go',
  'rs',
  'css',
  'html',
  'xml',
  'sql',
  'sh'
]

export async function createAttachment(file: File): Promise<Attachment | { error: string }> {
  const id = uid('a_')
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (file.type.startsWith('image/')) {
    if (file.size > 12 * 1024 * 1024) return { error: '图片超过 12MB，请压缩后再上传' }
    return {
      id,
      kind: 'image',
      name: file.name,
      mime: file.type,
      size: file.size,
      dataUrl: await compressImage(file)
    }
  }

  if (file.type.startsWith('audio/')) {
    if (file.size > 25 * 1024 * 1024) return { error: '音频超过 25MB' }
    return {
      id,
      kind: 'audio',
      name: file.name,
      mime: file.type,
      size: file.size,
      dataUrl: await readAsDataUrl(file)
    }
  }

  if (file.type.startsWith('text/') || TEXT_EXTENSIONS.includes(ext)) {
    if (file.size > 4 * 1024 * 1024) return { error: '文档超过 4MB' }
    const text = await file.text()
    return {
      id,
      kind: 'document',
      name: file.name,
      mime: file.type || 'text/plain',
      size: file.size,
      text: text.slice(0, 40000)
    }
  }

  return { error: `暂不支持 ${ext ? `.${ext}` : '该'} 格式，请上传图片、文本/代码文件或音频` }
}

export const MODE_LABEL: Record<ChatMode, string> = {
  text: '文本对话',
  image: '生成图片',
  voice: '语音对话'
}
