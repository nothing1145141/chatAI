import { useState } from 'react'
import {
  AudioLines,
  Check,
  Copy,
  FileText,
  PencilLine,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
  X
} from 'lucide-react'
import type { ChatMessage, ToolStep } from '@shared/types'
import { useAppStore } from '../store'
import { cn, formatTime } from '../lib/utils'
import { formatExactTokens } from '../lib/tokens'
import { Markdown } from './Markdown'
import { Button } from './ui/Button'

function AttachmentList({ message }: { message: ChatMessage }) {
  const files = message.attachments ?? []
  if (files.length === 0) return null
  const images = files.filter((file) => file.kind === 'image')
  const others = files.filter((file) => file.kind !== 'image')

  return (
    <div className="mb-2 flex flex-col gap-2">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((file) => (
            <img
              key={file.id}
              src={file.dataUrl}
              alt={file.name}
              className="h-[92px] w-[92px] rounded-lg border border-line object-cover"
            />
          ))}
        </div>
      )}
      {others.map((file) => {
        const Icon = file.kind === 'audio' ? AudioLines : FileText
        return (
          <div
            key={file.id}
            className="flex w-fit items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink-soft"
          >
            <Icon className="h-3.5 w-3.5 text-muted" strokeWidth={1.8} />
            <span className="max-w-[220px] truncate">{file.name}</span>
            <span className="text-faint">{file.kind === 'audio' ? '音频' : '文档'}</span>
          </div>
        )
      })}
    </div>
  )
}

function ToolSteps({ steps, running }: { steps: ToolStep[]; running: boolean }) {
  return (
    <div className="mb-2.5 flex flex-col gap-1.5">
      {steps.map((step) => {
        const pending = running && !step.result
        const label = step.name === 'web_search' ? '联网搜索' : step.name === 'read_url' ? '读取网页' : step.name
        return (
          <details
            key={step.id}
            className="group rounded-lg border border-line bg-surface-muted/60 px-3 py-2 text-[12px]"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 text-muted">
              {pending ? (
                <span className="h-3 w-3 animate-spin rounded-full border border-line-strong border-t-transparent" />
              ) : (
                <Check className="h-3.5 w-3.5 text-[var(--ink-soft)]" strokeWidth={2} />
              )}
              <span className="font-medium text-ink-soft">{label}</span>
              <span className="truncate text-faint">
                {String(step.args.query ?? step.args.url ?? '')}
              </span>
              <span className="ml-auto text-[11px] text-faint">
                {pending ? '执行中' : step.ok ? '完成' : '失败'}
              </span>
            </summary>
            <pre className="mt-2 max-h-[180px] overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface p-2.5 font-mono text-[11.5px] leading-relaxed text-muted">
              {step.result || '（等待返回）'}
            </pre>
          </details>
        )
      })}
    </div>
  )
}

interface Props {
  message: ChatMessage
  streaming: boolean
  isLast: boolean
}

export function MessageItem({ message, streaming, isLast }: Props) {
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(message.content)
  const notify = useAppStore((state) => state.notify)
  const speak = useAppStore((state) => state.speak)
  const regenerate = useAppStore((state) => state.regenerate)
  const editUserMessage = useAppStore((state) => state.editUserMessage)
  const stop = useAppStore((state) => state.stop)

  const isUser = message.role === 'user'
  const streamingHere = streaming && isLast && !isUser
  const empty = !message.content && !(message.images ?? []).length && !message.error

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const actions = (
    <div
      className={cn(
        'flex items-center gap-0.5 opacity-0 transition-opacity duration-150',
        'group-hover:opacity-100 focus-within:opacity-100'
      )}
    >
      <Button variant="ghost" size="icon-sm" title="复制" onClick={copy}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
      {isUser ? (
        <Button
          variant="ghost"
          size="icon-sm"
          title="编辑并重新发送"
          onClick={() => {
            setDraft(message.content)
            setEditing(true)
          }}
        >
          <PencilLine className="h-3.5 w-3.5" />
        </Button>
      ) : (
        <>
          <Button variant="ghost" size="icon-sm" title="重新生成" onClick={() => void regenerate(message.id)}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="朗读"
            onClick={() => void speak(message.content)}
          >
            <Volume2 className="h-3.5 w-3.5" />
          </Button>
        </>
      )}
    </div>
  )

  if (isUser) {
    return (
      <div className="group flex flex-col items-end gap-1.5 animate-rise">
        <div className="flex max-w-[82%] flex-col items-end">
          <AttachmentList message={message} />
          {editing ? (
            <div className="w-[min(560px,80vw)] rounded-2xl border border-line-strong bg-surface p-3 shadow-[var(--shadow-sm)]">
              <textarea
                value={draft}
                rows={3}
                onChange={(event) => setDraft(event.target.value)}
                className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-ink outline-none"
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                  取消
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setEditing(false)
                    void editUserMessage(message.id, draft)
                  }}
                >
                  保存并重新发送
                </Button>
              </div>
            </div>
          ) : (
            message.content && (
              <div className="whitespace-pre-wrap break-words rounded-[16px] rounded-br-[5px] bg-surface-muted px-4 py-2.5 text-[14px] leading-relaxed text-ink">
                {message.content}
              </div>
            )
          )}
        </div>
        <div className="flex items-center gap-1 text-[11px] text-faint">
          {actions}
          <span className="ml-1 opacity-0 transition-opacity group-hover:opacity-100">
            {formatTime(message.createdAt)}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="group flex gap-3 animate-rise">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface shadow-[var(--shadow-sm)]">
        <Sparkles className="h-[14px] w-[14px] text-ink-soft" strokeWidth={1.8} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-medium text-ink-soft">{message.modelLabel ?? 'AI'}</span>
          <span className="text-[11px] text-faint">{formatTime(message.createdAt)}</span>
          {message.usage && message.usage.totalTokens > 0 && (
            <span className="flex items-center gap-1.5 text-[11px] text-faint">
              <span className="h-2.5 w-px bg-line-strong" />
              <span
                title={
                  message.usage.estimated
                    ? `供应商未返回用量，以下为本地估算\n输入约 ${formatExactTokens(message.usage.promptTokens)} · 输出约 ${formatExactTokens(message.usage.completionTokens)}`
                    : `输入 ${formatExactTokens(message.usage.promptTokens)} · 输出 ${formatExactTokens(message.usage.completionTokens)}`
                }
              >
                {message.usage.estimated ? '约 ' : ''}
                {formatExactTokens(message.usage.totalTokens)} tokens
              </span>
              {message.usage.tokensPerSecond > 0 && (
                <>
                  <span>·</span>
                  <span title="生成速度">{message.usage.tokensPerSecond.toFixed(0)} tok/s</span>
                </>
              )}
            </span>
          )}
        </div>

        {(message.toolSteps ?? []).length > 0 && (
          <ToolSteps steps={message.toolSteps ?? []} running={streamingHere} />
        )}

        {(message.images ?? []).length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-2.5">
            {(message.images ?? []).map((src, index) => (
              <img
                key={index}
                src={src}
                alt="生成结果"
                className="w-full max-w-[420px] rounded-xl border border-line"
              />
            ))}
          </div>
        )}

        {message.content ? (
          <div className="relative">
            <Markdown text={message.content} />
            {streamingHere && <span className="caret" />}
          </div>
        ) : (
          empty &&
          streamingHere && (
            <div className="flex items-center gap-1.5 py-1.5">
              <span className="dot" />
              <span className="dot" style={{ animationDelay: '0.16s' }} />
              <span className="dot" style={{ animationDelay: '0.32s' }} />
            </div>
          )
        )}

        {message.error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,var(--line))] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)] px-3 py-2 text-[12.5px] text-[var(--danger)]">
            <X className="mt-[2px] h-3.5 w-3.5 shrink-0" />
            <span className="whitespace-pre-wrap break-words">{message.error}</span>
          </div>
        )}

        <div className="mt-1 flex h-7 items-center gap-1">
          {streamingHere ? (
            <Button size="sm" variant="ghost" onClick={stop} className="gap-1.5 text-[12px]">
              <Square className="h-3 w-3" /> 停止生成
            </Button>
          ) : (
            actions
          )}
        </div>
      </div>
    </div>
  )
}
