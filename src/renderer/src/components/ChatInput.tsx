import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  AudioLines,
  FileText,
  Globe,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Square,
  X
} from 'lucide-react'
import type { Attachment } from '@shared/types'
import { useAppStore } from '../store'
import { cn, createAttachment } from '../lib/utils'
import { estimateMessagesTokens, estimateTokens, formatTokens } from '../lib/tokens'
import { Button } from './ui/Button'
import { ModelSelector } from './ModelSelector'
import { ChatSettingsPopover } from './ChatSettingsPopover'

const ACCEPT =
  'image/*,audio/*,.txt,.md,.markdown,.json,.csv,.tsv,.log,.yml,.yaml,.ts,.tsx,.js,.jsx,.py,.java,.go,.rs,.css,.html,.xml,.sql,.sh'

const PLACEHOLDER = {
  text: '给 AI 发送消息，Enter 发送 / Shift + Enter 换行',
  image: '描述你想生成的画面，例如：极简风格的耳机产品图，柔和侧光',
  voice: '输入内容，回答会自动朗读'
}

export function ChatInput() {
  const settings = useAppStore((state) => state.settings)
  const conversations = useAppStore((state) => state.conversations)
  const activeId = useAppStore((state) => state.activeId)
  const streaming = useAppStore((state) => state.streaming)
  const generating = useAppStore((state) => state.generating)
  const sendMessage = useAppStore((state) => state.sendMessage)
  const stop = useAppStore((state) => state.stop)
  const setConversationModel = useAppStore((state) => state.setConversationModel)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const notify = useAppStore((state) => state.notify)
  const transcribe = useAppStore((state) => state.transcribe)

  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [recording, setRecording] = useState(false)
  const [dragging, setDragging] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)

  const conversation = conversations.find((item) => item.id === activeId) ?? null
  const mode = conversation?.mode ?? 'text'
  const busy = streaming || generating
  const canSend = (text.trim().length > 0 || attachments.length > 0) && !busy

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [text])

  useEffect(() => {
    setText('')
    setAttachments([])
  }, [activeId])

  const availableModels = settings.models.filter((model) =>
    mode === 'image' ? model.capability === 'image' : model.capability !== 'image' && model.capability !== 'tts'
  )

  const addFiles = async (files: FileList | File[]): Promise<void> => {
    const list = Array.from(files)
    for (const file of list) {
      const attachment = await createAttachment(file)
      if ('error' in attachment) {
        notify(attachment.error, 'error')
        continue
      }
      setAttachments((prev) => [...prev, attachment])
      if (attachment.kind === 'audio') {
        notify('正在转写音频…')
        const result = await transcribe(attachment)
        if (result) setText((prev) => (prev ? `${prev} ${result}` : result))
      }
    }
  }

  const send = (): void => {
    if (!canSend) return
    void sendMessage(text, attachments)
    setText('')
    setAttachments([])
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const toggleRecord = async (): Promise<void> => {
    if (recording) {
      recorderRef.current?.stop()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: BlobPart[] = []
      recorder.ondataavailable = (event) => chunks.push(event.data)
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        setRecording(false)
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: blob.type })
        const attachment = await createAttachment(file)
        if ('error' in attachment) {
          notify(attachment.error, 'error')
          return
        }
        const result = await transcribe(attachment)
        if (result) setText((prev) => (prev ? `${prev} ${result}` : result))
        else notify('未获取到转写内容，已作为音频附件保留')
        if (!result) setAttachments((prev) => [...prev, attachment])
      }
      recorder.start()
      recorderRef.current = recorder
      setRecording(true)
    } catch {
      notify('无法访问麦克风，请检查系统权限', 'error')
    }
  }

  if (!conversation) return null

  const activeModel =
    settings.models.find((model) => model.id === conversation.modelId) ??
    settings.models.find((model) => model.id === settings.defaultTextModelId)
  const contextLimit = activeModel?.contextWindow ?? null
  const usedTokens = estimateMessagesTokens(conversation.messages) + estimateTokens(text)
  const percent = contextLimit ? Math.round((usedTokens / contextLimit) * 100) : null

  return (
    <div className="w-full px-6 pb-5">
      <div className="mx-auto w-full max-w-[800px]">
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            void addFiles(event.dataTransfer.files)
          }}
          className={cn(
            'rounded-[16px] border bg-surface px-3 pb-2.5 pt-3 transition-all duration-200',
            'shadow-[var(--shadow-sm)]',
            dragging
              ? 'border-[color-mix(in_srgb,var(--accent)_55%,var(--line))] shadow-[var(--shadow-md)]'
              : 'border-line',
            'focus-within:border-line-strong focus-within:shadow-[var(--shadow-md)]'
          )}
        >
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((file) => {
                const Icon = file.kind === 'image' ? ImageIcon : file.kind === 'audio' ? AudioLines : FileText
                return (
                  <div
                    key={file.id}
                    className="group relative flex items-center gap-2 rounded-lg border border-line bg-surface-muted py-1.5 pl-1.5 pr-7"
                  >
                    {file.kind === 'image' && file.dataUrl ? (
                      <img src={file.dataUrl} alt={file.name} className="h-8 w-8 rounded object-cover" />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded bg-surface">
                        <Icon className="h-3.5 w-3.5 text-muted" strokeWidth={1.8} />
                      </span>
                    )}
                    <span className="max-w-[140px] truncate text-[12px] text-ink-soft">{file.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((item) => item.id !== file.id))
                      }
                      className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-faint transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            placeholder={PLACEHOLDER[mode]}
            onChange={(event) => setText(event.target.value)}
            onPaste={(event) => {
              const files = event.clipboardData?.files
              if (files && files.length > 0) {
                event.preventDefault()
                void addFiles(files)
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                send()
              }
            }}
            className="max-h-[200px] w-full resize-none bg-transparent px-1 text-[14.5px] leading-[1.65] text-ink outline-none placeholder:text-faint"
          />

          <div className="mt-1.5 flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              title="添加附件"
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip className="h-4 w-4" strokeWidth={1.8} />
            </Button>

            {mode === 'text' && (
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={settings.webSearchEnabled}
                title={settings.webSearchEnabled ? '点击关闭联网搜索' : '点击开启联网搜索'}
                onClick={() => updateSettings({ webSearchEnabled: !settings.webSearchEnabled })}
                className={cn(
                  'gap-1.5 px-2 text-[12px]',
                  settings.webSearchEnabled
                    ? 'border-[color-mix(in_srgb,var(--accent)_28%,var(--line))] bg-accent-soft text-[var(--accent)]'
                    : 'text-muted'
                )}
              >
                <Globe className="h-3.5 w-3.5" strokeWidth={1.8} />
                联网搜索
              </Button>
            )}

            {mode !== 'text' && (
              <span className="ml-0.5 flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[11.5px] text-muted">
                {mode === 'image' ? <ImageIcon className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                {mode === 'image' ? '生图' : '语音'}
              </span>
            )}

            <ModelSelector
              models={availableModels}
              providers={settings.providers}
              value={conversation.modelId}
              onChange={(id) => setConversationModel(conversation.id, id)}
            />

            <ChatSettingsPopover modelId={conversation.modelId} />

            <div className="ml-auto flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                title={recording ? '停止录音' : '语音输入'}
                onClick={() => void toggleRecord()}
                className={cn(recording && 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]')}
              >
                <Mic className="h-4 w-4" strokeWidth={1.8} />
              </Button>

              {busy ? (
                <Button
                  variant="primary"
                  size="icon"
                  title="停止生成"
                  onClick={stop}
                  className="h-8 w-8 rounded-full"
                >
                  <Square className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="icon"
                  title="发送"
                  disabled={!canSend}
                  onClick={send}
                  className="h-8 w-8 rounded-full"
                >
                  <ArrowUp className="h-4 w-4" strokeWidth={2.2} />
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3 px-1">
          <p className="truncate text-[11px] text-faint">AI 可能会犯错，重要信息请核实</p>
          <div
            className="flex shrink-0 items-center gap-2 text-[11px] text-faint"
            title={
              contextLimit
                ? `当前上下文约 ${usedTokens} tokens，模型窗口 ${contextLimit} tokens`
                : `当前上下文约 ${usedTokens} tokens，未限制上限`
            }
          >
            {percent !== null && (
              <div className="h-1 w-14 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    percent > 85 ? 'bg-[var(--danger)]' : 'bg-[var(--ink-soft)]'
                  )}
                  style={{ width: `${Math.min(100, Math.max(2, percent))}%` }}
                />
              </div>
            )}
            <span>
              上下文 {formatTokens(usedTokens)}
              {contextLimit ? ` / ${formatTokens(contextLimit)}` : ' · 最大'}
            </span>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPT}
          hidden
          onChange={(event) => {
            if (event.target.files) void addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
    </div>
  )
}
