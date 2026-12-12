import { useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { ChatWindow } from './components/ChatWindow'
import { SettingsPage } from './components/SettingsPage'
import { Toast } from './components/Toast'
import { useAppStore } from './store'

function useThemeSync(): void {
  const theme = useAppStore((state) => state.settings.theme)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') {
      const media = window.matchMedia('(prefers-color-scheme: dark)')
      const apply = (dark: boolean): void => {
        root.classList.toggle('dark', dark)
      }
      apply(media.matches)
      const onChange = (event: MediaQueryListEvent): void => apply(event.matches)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    }
    root.classList.toggle('dark', theme === 'dark')
    return undefined
  }, [theme])
}

export default function App() {
  const hydrate = useAppStore((state) => state.hydrate)
  const hydrated = useAppStore((state) => state.hydrated)
  const view = useAppStore((state) => state.view)
  const zoom = useAppStore((state) => state.settings.zoom)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * zoom}px`
  }, [zoom])

  useThemeSync()

  if (!hydrated) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas">
        <div className="flex items-center gap-2 text-[12.5px] text-muted">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border border-line-strong border-t-transparent" />
          正在载入工作区…
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas text-ink">
      {view === 'settings' ? (
        <SettingsPage />
      ) : (
        <>
          <Sidebar />
          <ChatWindow />
        </>
      )}
      <Toast />
    </div>
  )
}
