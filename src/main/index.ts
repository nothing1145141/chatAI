import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { BackupPayload, TranscribeInput } from '@shared/api'
import type { ChatRequest, Conversation, Settings } from '@shared/types'
import { loadConversations, loadSettings, saveConversations, saveSettings } from './store'
import { abortChat, startChat } from './chat'
import { searchWeb } from './tools'
import { generateImage, speak, transcribe } from './media'
import { listModels } from './listModels'

let mainWindow: BrowserWindow | null = null

// 部分 Windows 环境（例如启用了 Code Integrity 策略的机器）会阻止 Chromium
// 沙箱初始化，进程会以 0x80000003 立即退出。关闭沙箱以保证应用可正常启动。
app.commandLine.appendSwitch('no-sandbox')
app.commandLine.appendSwitch('disable-gpu-sandbox')

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 940,
    minHeight: 600,
    show: false,
    backgroundColor: '#F8F9FB',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => loadSettings())
  ipcMain.handle('settings:save', (_event, settings: Settings) => {
    saveSettings(settings)
  })

  ipcMain.handle('conv:load', () => loadConversations())
  ipcMain.handle('conv:saveAll', (_event, conversations: Conversation[]) => {
    saveConversations(conversations)
  })

  ipcMain.handle('chat:start', (event, req: ChatRequest) => {
    const sender = event.sender
    startChat(req, (chatEvent) => {
      if (!sender.isDestroyed()) sender.send('chat:event', chatEvent)
    })
  })
  ipcMain.handle('chat:abort', (_event, requestId: string) => {
    abortChat(requestId)
  })

  ipcMain.handle('tts:speak', async (_event, text: string, modelId?: string) => {
    try {
      return await speak(text, modelId)
    } catch (error: any) {
      return { error: String(error?.message ?? error) }
    }
  })

  ipcMain.handle('image:generate', async (_event, prompt: string, modelId?: string) => {
    try {
      return await generateImage(prompt, modelId)
    } catch (error: any) {
      return { error: String(error?.message ?? error) }
    }
  })

  ipcMain.handle('stt:transcribe', async (_event, input: TranscribeInput) => {
    try {
      return await transcribe(input)
    } catch (error: any) {
      return { error: String(error?.message ?? error) }
    }
  })

  ipcMain.handle('models:list', async (_event, providerId: string) => {
    try {
      return await listModels(providerId)
    } catch (error: any) {
      return { error: String(error?.message ?? error) }
    }
  })

  ipcMain.handle('tools:test', async (_event, query: string) => {
    try {
      const hits = await searchWeb(query, loadSettings().search, 5)
      return { ok: true, message: `搜索成功，返回 ${hits.length} 条结果`, hits }
    } catch (error: any) {
      return { ok: false, message: String(error?.message ?? error), hits: [] }
    }
  })

  ipcMain.handle('data:export', async (_event, payload: BackupPayload) => {
    try {
      const options = {
        title: '导出聊天记录',
        defaultPath: `aurora-chat-backup-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: 'JSON', extensions: ['json'] }]
      }
      const result = mainWindow
        ? await dialog.showSaveDialog(mainWindow, options)
        : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return { ok: false }
      await fs.writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf-8')
      return { ok: true, path: result.filePath }
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) }
    }
  })

  ipcMain.handle('data:import', async () => {
    try {
      const options = {
        title: '导入聊天记录',
        properties: ['openFile' as const],
        filters: [{ name: 'JSON', extensions: ['json'] }]
      }
      const result = mainWindow
        ? await dialog.showOpenDialog(mainWindow, options)
        : await dialog.showOpenDialog(options)
      if (result.canceled || result.filePaths.length === 0) return { ok: false }
      const raw = await fs.readFile(result.filePaths[0], 'utf-8')
      return { ok: true, data: JSON.parse(raw) as BackupPayload }
    } catch (error: any) {
      return { ok: false, error: String(error?.message ?? error) }
    }
  })

  ipcMain.handle('shell:open', (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
  })
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.aurora.chat')
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
