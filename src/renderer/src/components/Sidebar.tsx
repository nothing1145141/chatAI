import { useMemo, useState } from 'react'
import {
  ChevronDown,
  Image as ImageIcon,
  Mic,
  MoreHorizontal,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PencilLine,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  StarOff,
  Sun,
  Trash2
} from 'lucide-react'
import type { ChatMode, Conversation } from '@shared/types'
import { useAppStore } from '../store'
import { cn, formatTime, groupConversations } from '../lib/utils'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Menu, MenuDivider, MenuItem } from './ui/Menu'

const MODE_ITEMS: { mode: ChatMode; icon: typeof Sparkles; label: string; hint: string }[] = [
  { mode: 'text', icon: Sparkles, label: '文本对话', hint: '问答、写作、分析' },
  { mode: 'image', icon: ImageIcon, label: '生成图片', hint: '用文字描述生成画面' },
  { mode: 'voice', icon: Mic, label: '语音对话', hint: '回答自动朗读' }
]

export function Sidebar() {
  const conversations = useAppStore((state) => state.conversations)
  const activeId = useAppStore((state) => state.activeId)
  const collapsed = useAppStore((state) => state.sidebarCollapsed)
  const settings = useAppStore((state) => state.settings)
  const selectConversation = useAppStore((state) => state.selectConversation)
  const createConversation = useAppStore((state) => state.createConversation)
  const renameConversation = useAppStore((state) => state.renameConversation)
  const deleteConversation = useAppStore((state) => state.deleteConversation)
  const toggleFavorite = useAppStore((state) => state.toggleFavorite)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)
  const setView = useAppStore((state) => state.setView)
  const updateSettings = useAppStore((state) => state.updateSettings)

  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<Conversation | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [removing, setRemoving] = useState<Conversation | null>(null)

  const groups = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const filtered = keyword
      ? conversations.filter(
          (conv) =>
            conv.title.toLowerCase().includes(keyword) ||
            conv.messages.some((message) => message.content.toLowerCase().includes(keyword))
        )
      : conversations
    return groupConversations(filtered)
  }, [conversations, query])

  const activeModel = settings.models.find(
    (model) => model.id === (conversations.find((conv) => conv.id === activeId)?.modelId ?? settings.defaultTextModelId)
  )
  const provider = settings.providers.find((item) => item.id === activeModel?.providerId)
  const isDark = settings.theme === 'dark'

  const newChatButton = (
    <div className="flex items-center gap-1 rounded-[10px] bg-ink p-1 shadow-[var(--shadow-sm)]">
      <button
        type="button"
        onClick={() => createConversation('text')}
        className="flex h-8 flex-1 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium text-inverse transition-opacity hover:opacity-90"
      >
        <Plus className="h-4 w-4" strokeWidth={2.2} />
        新建对话
      </button>
      <Menu
        panelClassName="w-[200px]"
        trigger={
          <button
            type="button"
            className="flex h-8 w-7 items-center justify-center rounded-lg text-inverse transition-opacity hover:opacity-70"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        }
      >
        {(close) => (
          <div>
            <div className="px-2.5 py-1.5 text-[11px] text-faint">选择对话类型</div>
            {MODE_ITEMS.map((item) => (
              <MenuItem
                key={item.mode}
                icon={<item.icon className="h-3.5 w-3.5" strokeWidth={1.8} />}
                onClick={() => {
                  createConversation(item.mode)
                  close()
                }}
              >
                <span className="block text-[12.5px]">{item.label}</span>
                <span className="block text-[11px] text-faint">{item.hint}</span>
              </MenuItem>
            ))}
          </div>
        )}
      </Menu>
    </div>
  )

  if (collapsed) {
    return (
      <aside className="flex w-[64px] shrink-0 flex-col items-center gap-2 border-r border-line bg-surface py-3">
        <Button variant="ghost" size="icon-sm" title="展开侧边栏" onClick={toggleSidebar}>
          <PanelLeftOpen className="h-4 w-4" strokeWidth={1.8} />
        </Button>
        <Button variant="primary" size="icon" title="新建对话" onClick={() => createConversation('text')}>
          <Plus className="h-4 w-4" strokeWidth={2.2} />
        </Button>
        <Button variant="ghost" size="icon-sm" title="搜索" onClick={toggleSidebar}>
          <Search className="h-4 w-4" strokeWidth={1.8} />
        </Button>
        <div className="mt-auto flex flex-col items-center gap-1">
          <Button variant="ghost" size="icon-sm" title="设置" onClick={() => setView('settings')}>
            <Settings className="h-4 w-4" strokeWidth={1.8} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="切换主题"
            onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
          >
            {isDark ? <Sun className="h-4 w-4" strokeWidth={1.8} /> : <Moon className="h-4 w-4" strokeWidth={1.8} />}
          </Button>
          <div className="mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-surface-muted text-[11px] font-medium text-ink-soft">
            ME
          </div>
        </div>
      </aside>
    )
  }

  return (
    <aside className="flex w-[260px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2 px-3 pb-2 pt-3.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-ink">
          <Sparkles className="h-[14px] w-[14px] text-inverse" strokeWidth={1.9} />
        </div>
        <div className="flex-1">
          <div className="text-[13.5px] font-semibold leading-tight text-ink">Modern AI Chat</div>
          <div className="text-[10.5px] leading-tight text-faint">Desktop</div>
        </div>
        <Button variant="ghost" size="icon-sm" title="折叠侧边栏" onClick={toggleSidebar}>
          <PanelLeftClose className="h-4 w-4" strokeWidth={1.8} />
        </Button>
      </div>

      <div className="px-3 pb-2 pt-1">{newChatButton}</div>

      <div className="px-3 pb-1.5">
        <div className="flex items-center gap-2 rounded-lg border border-transparent bg-surface-muted px-2.5 py-1.5 transition-colors focus-within:border-line-strong focus-within:bg-surface">
          <Search className="h-3.5 w-3.5 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索对话"
            className="w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-faint"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-[11px] text-faint hover:text-ink">
              清除
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {groups.length === 0 && (
          <div className="px-3 py-8 text-center text-[12px] text-faint">
            {query ? '没有匹配的对话' : '还没有对话，点击上方新建'}
          </div>
        )}
        {groups.map((group) => (
          <div key={group.key} className="mb-1.5">
            <div className="px-2.5 py-1.5 text-[10.5px] font-medium uppercase tracking-wide text-faint">
              {group.label}
            </div>
            {group.items.map((conv) => (
              <div
                key={conv.id}
                onClick={() => selectConversation(conv.id)}
                className={cn(
                  'group relative flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-[7px] transition-colors',
                  conv.id === activeId ? 'bg-surface-active' : 'hover:bg-surface-hover'
                )}
              >
                {conv.favorite && <Star className="h-3 w-3 shrink-0 fill-current text-ink-soft" />}
                <div className="min-w-0 flex-1">
                  <div
                    className={cn(
                      'truncate text-[12.5px] leading-snug',
                      conv.id === activeId ? 'font-medium text-ink' : 'text-ink-soft'
                    )}
                  >
                    {conv.title}
                  </div>
                  <div className="mt-[1px] text-[10.5px] text-faint">
                    {formatTime(conv.updatedAt)} · {conv.messages.length} 条消息
                  </div>
                </div>
                <div className="opacity-0 transition-opacity group-hover:opacity-100">
                  <Menu
                    panelClassName="w-[168px]"
                    trigger={
                      <button
                        type="button"
                        className="flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-active hover:text-ink"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                    }
                  >
                    {(close) => (
                      <div>
                        <MenuItem
                          icon={<PencilLine className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setRenaming(conv)
                            setRenameDraft(conv.title)
                            close()
                          }}
                        >
                          重命名
                        </MenuItem>
                        <MenuItem
                          icon={
                            conv.favorite ? <StarOff className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />
                          }
                          onClick={() => {
                            toggleFavorite(conv.id)
                            close()
                          }}
                        >
                          {conv.favorite ? '取消收藏' : '收藏'}
                        </MenuItem>
                        <MenuDivider />
                        <MenuItem
                          danger
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setRemoving(conv)
                            close()
                          }}
                        >
                          删除
                        </MenuItem>
                      </div>
                    )}
                  </Menu>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="border-t border-line px-3 py-2.5">
        <div className="mb-1.5 flex items-center gap-2 rounded-lg px-1 py-1">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-surface-muted">
            <Sparkles className="h-3 w-3 text-ink-soft" strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-medium text-ink">
              {activeModel?.label ?? '未配置模型'}
            </div>
            <div className="truncate text-[10.5px] text-faint">
              {provider ? (provider.apiKey ? provider.name : '未配置密钥') : '未配置供应商'}
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" title="设置" onClick={() => setView('settings')}>
            <Settings className="h-4 w-4" strokeWidth={1.8} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="切换主题"
            onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
          >
            {isDark ? <Sun className="h-4 w-4" strokeWidth={1.8} /> : <Moon className="h-4 w-4" strokeWidth={1.8} />}
          </Button>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-muted text-[11px] font-medium text-ink-soft">
            ME
          </span>
        </div>
      </div>

      <Dialog
        open={Boolean(renaming)}
        title="重命名对话"
        description="给这段对话一个更容易识别的名字。"
        onClose={() => setRenaming(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (renaming) renameConversation(renaming.id, renameDraft)
                setRenaming(null)
              }}
            >
              保存
            </Button>
          </>
        }
      >
        <input
          autoFocus
          value={renameDraft}
          onChange={(event) => setRenameDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && renaming) {
              renameConversation(renaming.id, renameDraft)
              setRenaming(null)
            }
          }}
          className="w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus:border-line-strong"
        />
      </Dialog>

      <Dialog
        open={Boolean(removing)}
        title="删除对话"
        description={`「${removing?.title ?? ''}」将被永久删除，此操作无法撤销。`}
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              className="bg-[var(--danger)] text-white"
              onClick={() => {
                if (removing) deleteConversation(removing.id)
                setRemoving(null)
              }}
            >
              删除
            </Button>
          </>
        }
      />
    </aside>
  )
}
