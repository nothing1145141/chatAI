import { BookOpen, Code2, Image as ImageIcon, Mic, PenLine, Sparkles } from 'lucide-react'
import type { ChatMode } from '@shared/types'
import { useAppStore } from '../store'
import { SUGGESTIONS } from '../lib/mock'

const ICONS = {
  sparkles: Sparkles,
  code: Code2,
  pen: PenLine,
  book: BookOpen
}

const MODE_COPY: Record<ChatMode, { title: string; subtitle: string }> = {
  text: {
    title: '有什么可以帮你？',
    subtitle: '探索想法、解决问题，让 AI 成为你的得力助手。'
  },
  image: {
    title: '想生成什么样的画面？',
    subtitle: '描述主体、风格与光线，我会把它们渲染成图片。'
  },
  voice: {
    title: '想聊点什么？',
    subtitle: '发送消息后，回答会自动用语音读给你听。'
  }
}

const IMAGE_SUGGESTIONS = [
  { icon: 'sparkles' as const, title: '极简产品图', description: '白色背景上的耳机特写', prompt: '一张极简风格的无线耳机产品图，白色背景，柔和侧光，微距细节' },
  { icon: 'sparkles' as const, title: '城市插画', description: '黄昏时分的街道', prompt: '黄昏时分的城市街道插画，暖色光晕，电影感构图，扁平笔触' },
  { icon: 'sparkles' as const, title: 'App 界面', description: '浅色系仪表盘', prompt: '一张浅色系 SaaS 仪表盘界面设计稿，留白充足，柔和阴影，现代字体' },
  { icon: 'sparkles' as const, title: '自然风景', description: '雾中的森林湖面', prompt: '雾中的森林湖面，清晨光线，宁静氛围，写实摄影风格' }
]

export function Welcome({ mode }: { mode: ChatMode }) {
  const sendMessage = useAppStore((state) => state.sendMessage)
  const items = mode === 'image' ? IMAGE_SUGGESTIONS : SUGGESTIONS
  const copy = MODE_COPY[mode]

  return (
    <div className="flex w-full flex-1 justify-center overflow-y-auto px-6 py-8">
      <div className="m-auto w-full max-w-[720px]">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface shadow-[var(--shadow-sm)]">
            {mode === 'image' ? (
              <ImageIcon className="h-[18px] w-[18px] text-ink-soft" strokeWidth={1.8} />
            ) : mode === 'voice' ? (
              <Mic className="h-[18px] w-[18px] text-ink-soft" strokeWidth={1.8} />
            ) : (
              <Sparkles className="h-[18px] w-[18px] text-ink-soft" strokeWidth={1.8} />
            )}
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">{copy.title}</h1>
          <p className="mt-1.5 text-[13px] text-muted">{copy.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {items.map((item) => {
            const Icon = ICONS[item.icon]
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => void sendMessage(item.prompt, [])}
                className="group flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-all duration-200 hover:-translate-y-[1px] hover:border-line-strong hover:shadow-[var(--shadow-md)]"
              >
                <span className="mt-[1px] flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-soft transition-colors group-hover:bg-surface-hover">
                  <Icon className="h-[15px] w-[15px]" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink">{item.title}</span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-muted">
                    {item.description}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
