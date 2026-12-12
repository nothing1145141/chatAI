import { useEffect, useMemo, useRef, useState } from 'react'
import { Image as ImageIcon, Mic, MoreHorizontal, PencilLine, Sparkles, Star, Trash2 } from 'lucide-react'
import { useAppStore } from '../store'
import { MODE_LABEL } from '../lib/utils'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Menu, MenuDivider, MenuItem } from './ui/Menu'
import { ModelSelector } from './ModelSelector'
import { MessageItem } from './MessageItem'
import { ChatInput } from './ChatInput'
import { Welcome } from './Welcome'

export function ChatWindow() {
  const conversations = useAppStore((state) => state.conversations)
  const activeId = useAppStore((state) => state.activeId)
  const settings = useAppStore((state) => state.settings)
  const streaming = useAppStore((state) => state.streaming)
  const setConversationModel = useAppStore((state) => state.setConversationModel)
  const renameConversation = useAppStore((state) => state.renameConversation)
  const deleteConversation = useAppStore((state) => state.deleteConversation)
  const toggleFavorite = useAppStore((state) => state.toggleFavorite)
  const createConversation = useAppStore((state) => state.createConversation)

  const conversation = conversations.find((item) => item.id === activeId) ?? null
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState('')
  const [removing, setRemoving] = useState(false)

  const lastMessage = conversation?.messages[conversation.messages.length - 1]
  const messageKey = `${conversation?.messages.length ?? 0}-${lastMessage?.content.length ?? 0}`

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messageKey, activeId])

  const models = useMemo(() => {
    if (!conversation) return []
    return settings.models.filter((model) =>
      conversation.mode === 'image'
        ? model.capability === 'image'
        : model.capability !== 'image' && model.capability !== 'tts'
    )
  }, [settings.models, conversation])

  if (!conversation) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-canvas">
        <div className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface shadow-[var(--shadow-sm)]">
          <Sparkles className="h-[18px] w-[18px] text-ink-soft" strokeWidth={1.8} />
        </div>
        <p className="text-[13.5px] text-muted">还没有打开的对话</p>
        <Button variant="primary" onClick={() => createConversation('text')}>
          新建对话
        </Button>
      </main>
    )
  }

  const ModeIcon = conversation.mode === 'image' ? ImageIcon : conversation.mode === 'voice' ? Mic : Sparkles

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-canvas">
      <header className="flex h-[56px] shrink-0 items-center gap-2 border-b border-line px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-line bg-surface">
            <ModeIcon className="h-3 w-3 text-ink-soft" strokeWidth={1.9} />
          </span>
          <h1 className="max-w-[42vw] truncate text-[13.5px] font-medium text-ink">{conversation.title}</h1>
          <span className="hidden rounded-full border border-line px-2 py-[1px] text-[10.5px] text-faint sm:inline">
            {MODE_LABEL[conversation.mode]}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <ModelSelector
            align="end"
            models={models}
            providers={settings.providers}
            value={conversation.modelId}
            onChange={(id) => setConversationModel(conversation.id, id)}
          />
          <Menu
            panelClassName="w-[172px]"
            trigger={
              <Button variant="ghost" size="icon-sm" title="更多操作">
                <MoreHorizontal className="h-4 w-4" strokeWidth={1.8} />
              </Button>
            }
          >
            {(close) => (
              <div>
                <MenuItem
                  icon={<PencilLine className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setDraft(conversation.title)
                    setRenaming(true)
                    close()
                  }}
                >
                  重命名
                </MenuItem>
                <MenuItem
                  icon={<Star className="h-3.5 w-3.5" />}
                  onClick={() => {
                    toggleFavorite(conversation.id)
                    close()
                  }}
                >
                  {conversation.favorite ? '取消收藏' : '收藏对话'}
                </MenuItem>
                <MenuDivider />
                <MenuItem
                  danger
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setRemoving(true)
                    close()
                  }}
                >
                  删除对话
                </MenuItem>
              </div>
            )}
          </Menu>
        </div>
      </header>

      <div ref={scrollRef} className="flex flex-1 flex-col overflow-y-auto">
        {conversation.messages.length === 0 ? (
          <Welcome mode={conversation.mode} />
        ) : (
          <div className="mx-auto w-full max-w-[760px] px-6 py-7">
            {conversation.messages.map((message, index) => (
              <div key={message.id} className="mb-6 last:mb-2">
                <MessageItem
                  message={message}
                  streaming={streaming}
                  isLast={index === conversation.messages.length - 1}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0">
        <ChatInput />
      </div>

      <Dialog
        open={renaming}
        title="重命名对话"
        onClose={() => setRenaming(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                renameConversation(conversation.id, draft)
                setRenaming(false)
              }}
            >
              保存
            </Button>
          </>
        }
      >
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              renameConversation(conversation.id, draft)
              setRenaming(false)
            }
          }}
          className="w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-[13.5px] outline-none focus:border-line-strong"
        />
      </Dialog>

      <Dialog
        open={removing}
        title="删除对话"
        description="删除后无法恢复，确定继续吗？"
        onClose={() => setRemoving(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              className="bg-[var(--danger)] text-white"
              onClick={() => {
                deleteConversation(conversation.id)
                setRemoving(false)
              }}
            >
              删除
            </Button>
          </>
        }
      />
    </main>
  )
}
