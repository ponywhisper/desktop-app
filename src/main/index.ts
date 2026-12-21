import { app, BrowserWindow, ipcMain, nativeTheme, shell, systemPreferences } from 'electron'
import electronUpdater from 'electron-updater'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openSupportPage } from './support/open-support'
import { CaptureService } from './capture/capture-service'
import type { ApiKeyCheckResult, ApiKeyProvider, AppSettings, AudioSource, ExplanationResponse, ModelCheckResult, ModelKind, ModelOption, PonyWhisperApi, SttStatus, TranscriptUpdate, UpdateStatus } from '../shared/contracts'
import { initializeUserConfiguration, listApiKeyProviders, loadAppSettings, loadKeys, loadModelsCatalog, removeApiKey, resolveDeepgramRealtimeProfile, resolveGeminiLiveTranscribeProfile, resolveOpenAiSttProfile, resolveSonioxRealtimeProfile, resolveSttFormat, saveApiKey, systemLanguageFromLocales, type ModelsCatalog } from './config/load-config'
import { explainDetailed, explainSelection } from './ai/openai-responses'
import { classifyExplanationError } from './ai/explanation-error'
import { SessionAnswerHistory } from './ai/session-answer-history'
import { PcmPipeline } from './audio/pcm-pipeline'
import { SonioxRealtimeManager } from './stt/soniox-realtime'
import { OpenAiRealtimeManager } from './stt/openai-realtime'
import { DeepgramRealtimeManager } from './stt/deepgram-realtime'
import { GeminiLiveTranscribeManager } from './stt/gemini-live-transcribe'
import { SessionStore, type LocalSession } from './storage/session-store'
import { assertAudioSource, assertSampleRate, assertSessionId, isAppSettings, isValidDetailedAnswer, isValidExplanationRequest, isValidPcm } from './ipc/validation'
import { apiKeyCheckRequest, classifyModelCheckResponse, modelCheckRequest } from './models/model-check'
import { canInstallUpdate, updateChannel } from './updates/update-policy'
import { openManualMacDownload } from './updates/manual-mac-download'

const captureService = new CaptureService(
  (pcm, sampleRateHz) => {
    const status = pcmPipeline.push('system', pcm, sampleRateHz)
    if (status) for (const window of BrowserWindow.getAllWindows()) window.webContents.send('audio:status', status)
  },
  (meter) => { for (const window of BrowserWindow.getAllWindows()) window.webContents.send('capture:meter', meter) },
  () => resolveSttFormat(modelsCatalog, settings).sampleRateHz
)
let settings: AppSettings
let pcmPipeline: PcmPipeline
let modelsCatalog: ModelsCatalog | undefined
let userConfigDirectory = ''
let soniox: SonioxRealtimeManager | undefined
let openAiRealtime: OpenAiRealtimeManager | undefined
let deepgram: DeepgramRealtimeManager | undefined
let geminiLiveTranscribe: GeminiLiveTranscribeManager | undefined
let sessionStore: SessionStore | undefined
let activeSession: LocalSession | undefined
const activeAudioSources = new Set<AudioSource>()
const answerHistory = new SessionAnswerHistory()
let recordingOpen = false
const channel = updateChannel(app.isPackaged, process.platform, app.getName())
const isUpdateTest = channel === 'test'
const updaterEnabled = channel !== null
// Switch to 'automatic' only for signed, notarized releases after end-to-end testing.
const macUpdateMode = (): 'manual' | 'automatic' => 'manual'
if (app.isPackaged && (app.getName() === 'PonyWhisper Demo' || app.getName() === 'ponywhisper-screenshot-demo')) app.setPath('userData', join(app.getPath('appData'), 'PonyWhisper-Screenshot-Demo'))
if (app.isPackaged && process.platform === 'win32' && ['ponywhisper-arm64-test', 'PonyWhisper ARM64 Test'].includes(app.getName())) app.setPath('userData', join(app.getPath('appData'), 'PonyWhisper-ARM64-Test'))
if (isUpdateTest) app.setPath('userData', join(app.getPath('appData'), 'PonyWhisper-Update-Test'))
let updateStatus: UpdateStatus = { state: 'unavailable', currentVersion: app.getVersion() }
const updater = electronUpdater.autoUpdater
updater.autoDownload = false
updater.autoInstallOnAppQuit = false
updater.allowPrerelease = isUpdateTest
function publishUpdateStatus(next: UpdateStatus): void {
  updateStatus = next
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('updates:status', next)
}
function configureUpdater(): void {
  if (!updaterEnabled) return
  updater.channel = isUpdateTest ? 'beta' : 'latest'
  updater.allowDowngrade = false
  updater.on('checking-for-update', () => publishUpdateStatus({ state: 'checking', currentVersion: app.getVersion() }))
  updater.on('update-not-available', () => publishUpdateStatus({ state: 'up-to-date', currentVersion: app.getVersion() }))
  updater.on('update-available', (info) => publishUpdateStatus({ state: 'available', currentVersion: app.getVersion(), availableVersion: info.version }))
  updater.on('download-progress', (info) => publishUpdateStatus({ ...updateStatus, state: 'downloading', progress: Math.round(info.percent) }))
  updater.on('update-downloaded', (info) => publishUpdateStatus({ state: 'downloaded', currentVersion: app.getVersion(), availableVersion: info.version }))
  updater.on('error', () => publishUpdateStatus({ state: 'error', currentVersion: app.getVersion() }))
}

function bundledConfigDirectory(): string {
  const packagedConfig = join(process.resourcesPath, 'config')
  if (existsSync(packagedConfig)) return packagedConfig
  const appPathConfig = join(app.getAppPath(), 'config')
  return existsSync(appPathConfig) ? appPathConfig : join(process.cwd(), 'config')
}

function loadRuntimeConfiguration(): { settings: AppSettings; pipeline: PcmPipeline } {
  const bundledDirectory = bundledConfigDirectory()
  userConfigDirectory = join(app.getPath('userData'), 'config')
  initializeUserConfiguration(bundledDirectory, userConfigDirectory, systemLanguageFromLocales(app.getPreferredSystemLanguages()))
  const loadedSettings = loadAppSettings(userConfigDirectory)
  const catalog = loadModelsCatalog(bundledDirectory)
  modelsCatalog = catalog
  return {
    settings: loadedSettings,
    pipeline: new PcmPipeline(loadedSettings, resolveSttFormat(catalog, loadedSettings), (source, frame, format) => {
      soniox?.push(source, frame, format)
      openAiRealtime?.push(source, frame, format)
      deepgram?.push(source, frame, format)
      geminiLiveTranscribe?.push(source, frame, format)
    })
  }
}

function emitSttStatus(status: SttStatus): void {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('stt:status', status)
}

function emitTranscript(update: TranscriptUpdate): void {
  if (activeSession && sessionStore && update.finalDelta) {
    try { sessionStore.appendTranscriptSegment(activeSession.id, update.source, update.finalDelta) }
    catch (error) { console.error('Unable to save transcript segment:', error) }
  }
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('stt:transcript', update)
}

async function explanationResponse(action: () => Promise<import('../shared/contracts').ExplanationResult>): Promise<ExplanationResponse> {
  try {
    return { ok: true, result: await action() }
  } catch (error) {
    const code = classifyExplanationError(error)
    console.error('Explanation request failed:', code)
    return { ok: false, error: { code } }
  }
}

function startStt(source: AudioSource): void {
  try {
    const geminiProfile = resolveGeminiLiveTranscribeProfile(modelsCatalog, settings)
    if (geminiProfile) {
      if (!geminiLiveTranscribe) {
        const apiKey = loadKeys(userConfigDirectory)[geminiProfile.keyRef]
        if (!apiKey) throw new Error(`В config/keys.json отсутствует ключ ${geminiProfile.keyRef}.`)
        geminiLiveTranscribe = new GeminiLiveTranscribeManager(geminiProfile, apiKey, settings.conversationLanguage, { onStatus: emitSttStatus, onTranscript: emitTranscript })
      }
      geminiLiveTranscribe.start(source)
      return
    }
    const deepgramProfile = resolveDeepgramRealtimeProfile(modelsCatalog, settings)
    if (deepgramProfile) {
      if (!deepgram) {
        const apiKey = loadKeys(userConfigDirectory)[deepgramProfile.keyRef]
        if (!apiKey) throw new Error(`В config/keys.json отсутствует ключ ${deepgramProfile.keyRef}.`)
        deepgram = new DeepgramRealtimeManager(deepgramProfile, apiKey, settings.conversationLanguage, { onStatus: emitSttStatus, onTranscript: emitTranscript })
      }
      deepgram.start(source)
      return
    }
    const openAiProfile = resolveOpenAiSttProfile(modelsCatalog, settings)
    if (openAiProfile?.adapter === 'openai-realtime-v1') {
      if (!openAiRealtime) {
        const apiKey = loadKeys(userConfigDirectory)[openAiProfile.keyRef]
        if (!apiKey) throw new Error(`В config/keys.json отсутствует ключ ${openAiProfile.keyRef}.`)
        openAiRealtime = new OpenAiRealtimeManager(openAiProfile, apiKey, settings.conversationLanguage, { onStatus: emitSttStatus, onTranscript: emitTranscript })
      }
      openAiRealtime.start(source)
      return
    }
    const profile = resolveSonioxRealtimeProfile(modelsCatalog, settings)
    if (!profile) {
      emitSttStatus({ source, provider: 'soniox', state: 'error', message: 'Выбранный STT-профиль пока не поддержан.' })
      return
    }
    if (!soniox) {
      const apiKey = loadKeys(userConfigDirectory)[profile.keyRef]
      if (!apiKey) throw new Error(`В config/keys.json отсутствует ключ ${profile.keyRef}.`)
      soniox = new SonioxRealtimeManager(profile, apiKey, settings.conversationLanguage, {
        onStatus: emitSttStatus,
        onTranscript: emitTranscript
      })
    }
    soniox.start(source)
  } catch (error) {
    emitSttStatus({ source, provider: 'soniox', state: 'error' })
  }
}

function beginSessionFor(source: AudioSource): void {
  const beginsNewSession = activeAudioSources.size === 0
  activeAudioSources.add(source)
  if (beginsNewSession && !recordingOpen) { answerHistory.clear(); recordingOpen = true }
  if (!settings.saveSession || !sessionStore || activeSession) return
  const startedAt = new Date().toLocaleString('sv-SE').replace(' ', ', ')
  activeSession = sessionStore.createSession(`Meeting ${startedAt}`, settings.audioMode)
}

function stopSourceForSession(source: AudioSource): void {
  activeAudioSources.delete(source)
}

function finishCurrentSession(): void {
  if (activeAudioSources.size > 0) throw new Error('Сначала приостановьте запись.')
  if (activeSession && sessionStore) sessionStore.finish(activeSession)
  activeSession = undefined
  recordingOpen = false
  answerHistory.clear()
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 920,
    minHeight: 640,
    title: 'PonyWhisper',
    show: false,
    // Match the system fallback before the renderer reads its persisted choice.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#121212' : '#dedede',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  window.once('closed', () => { void captureService.stop('system') })
  window.once('ready-to-show', () => window.show())

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function listModels(kind: ModelKind): ModelOption[] {
  if (!modelsCatalog) return []
  return Object.entries(modelsCatalog.providers).flatMap(([providerId, provider]) => {
    if (!provider || typeof provider !== 'object' || Array.isArray(provider)) return []
    const group = (provider as Record<string, unknown>)[kind]
    if (!group || typeof group !== 'object' || Array.isArray(group)) return []
    return Object.keys(group as Record<string, unknown>).map((id) => ({ id: `${providerId}.${id}`, label: id, provider: providerId, kind }))
  })
}

async function checkModel(kind: ModelKind, modelId: string): Promise<ModelCheckResult> {
  const option = listModels(kind).find((item) => item.id === modelId)
  if (!option) return { state: 'unavailable' }
  const provider = modelsCatalog?.providers[option.provider]
  const keyRef = provider && typeof provider === 'object' && !Array.isArray(provider) ? (provider as Record<string, unknown>).keyRef : undefined
  const key = typeof keyRef === 'string' ? loadKeys(userConfigDirectory)[keyRef] : undefined
  if (!key) return { state: 'missing-key', provider: option.provider }
  const request = modelCheckRequest(option.provider, modelId, key)
  if (!request) return { state: 'provider-error' }
  try {
    const response = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(8_000) })
    if (response.ok) return { state: 'available' }
    return classifyModelCheckResponse(response.status)
  } catch { return { state: 'offline' } }
}

async function checkApiKey(providerId: string): Promise<ApiKeyCheckResult> {
  const provider = modelsCatalog?.providers[providerId]
  const keyRef = provider && typeof provider === 'object' && !Array.isArray(provider) ? (provider as Record<string, unknown>).keyRef : undefined
  const key = typeof keyRef === 'string' ? loadKeys(userConfigDirectory)[keyRef] : undefined
  if (!key) return { state: 'invalid-key' }
  return checkApiKeyValue(providerId, key)
}

async function checkApiKeyValue(providerId: string, key: string): Promise<ApiKeyCheckResult> {
  const request = apiKeyCheckRequest(providerId, key)
  if (!request) return { state: 'provider-error' }
  try {
    const response = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(8_000) })
    if (response.ok) return { state: 'available' }
    if (response.status === 400 || response.status === 401 || response.status === 403) return { state: 'invalid-key' }
    if (response.status === 429) return { state: 'rate-limited' }
    return { state: 'provider-error' }
  } catch { return { state: 'offline' } }
}

function registerIpc(): void {
  ipcMain.handle('updates:status', () => updateStatus)
  ipcMain.handle('updates:check', async () => { if (updaterEnabled && !['checking', 'downloading', 'downloaded', 'installing'].includes(updateStatus.state)) await updater.checkForUpdates().catch(() => {}) })
  ipcMain.handle('updates:download', async () => {
    if (!updaterEnabled || updateStatus.state !== 'available') return
    const available = updateStatus
    publishUpdateStatus({ ...available, state: 'downloading', progress: 0 })
    if (process.platform === 'darwin' && macUpdateMode() === 'manual') {
      try {
        if (!available.availableVersion) throw new Error('Missing update version')
        await openManualMacDownload(available.availableVersion, process.arch, (url) => shell.openExternal(url))
        publishUpdateStatus(available)
      } catch { publishUpdateStatus({ state: 'error', currentVersion: app.getVersion() }) }
      return
    }
    await updater.downloadUpdate().catch(() => publishUpdateStatus({ state: 'error', currentVersion: app.getVersion() }))
  })
  ipcMain.handle('updates:install', () => {
    if ((process.platform === 'darwin' && macUpdateMode() === 'manual') || !canInstallUpdate(updaterEnabled, updateStatus, recordingOpen, activeAudioSources.size)) return false
    publishUpdateStatus({ ...updateStatus, state: 'installing' })
    setTimeout(() => {
      if (recordingOpen || activeAudioSources.size > 0) {
        publishUpdateStatus({ ...updateStatus, state: 'downloaded' })
        return
      }
      try { updater.quitAndInstall() } catch { publishUpdateStatus({ state: 'error', currentVersion: app.getVersion() }) }
    }, 250)
    return true
  })
  ipcMain.handle('app:open-support', () => openSupportPage((url) => shell.openExternal(url), settings.interfaceLanguage))
  ipcMain.handle('app:bootstrap', () => ({
    platform: process.platform,
    settings,
    meters: captureService.getAll()
  }) satisfies Awaited<ReturnType<PonyWhisperApi['app']['bootstrap']>>)
  ipcMain.handle('app:save-settings', (_event, next: unknown) => {
    if (!isAppSettings(next)) throw new Error('Invalid settings payload.')
    if (activeAudioSources.size > 0) throw new Error('Нельзя менять настройки во время записи.')
    settings = next
    // A paused session has no active streams. Recreate their managers before
    // resume so its newly saved model, language, and key configuration applies.
    soniox = undefined; openAiRealtime = undefined; deepgram = undefined; geminiLiveTranscribe = undefined
    pcmPipeline = new PcmPipeline(settings, resolveSttFormat(modelsCatalog, settings), (source, frame, format) => { soniox?.push(source, frame, format); openAiRealtime?.push(source, frame, format); deepgram?.push(source, frame, format); geminiLiveTranscribe?.push(source, frame, format) })
    sessionStore?.applyRetention(settings.sessionRetentionDays)
    writeFileSync(join(userConfigDirectory, 'settings.json'), `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
    return settings
  })
  ipcMain.handle('models:list', (_event, kind: ModelKind): ModelOption[] => listModels(kind))
  ipcMain.handle('models:check', async (_event, kind: ModelKind, modelId: string): Promise<ModelCheckResult> => checkModel(kind, modelId))
  ipcMain.handle('keys:list', (): ApiKeyProvider[] => listApiKeyProviders(modelsCatalog, userConfigDirectory))
  ipcMain.handle('keys:save', (_event, providerId: unknown, value: unknown): ApiKeyProvider[] => {
    if (typeof providerId !== 'string' || typeof value !== 'string') throw new Error('Invalid API-key payload.')
    if (activeAudioSources.size > 0) throw new Error('Нельзя менять API-ключ во время записи.')
    saveApiKey(modelsCatalog, userConfigDirectory, providerId, value)
    // Existing idle managers close over their old key; recreate them for the next session.
    soniox = undefined; openAiRealtime = undefined; deepgram = undefined; geminiLiveTranscribe = undefined
    return listApiKeyProviders(modelsCatalog, userConfigDirectory)
  })
  ipcMain.handle('keys:remove', (_event, providerId: unknown): ApiKeyProvider[] => {
    if (typeof providerId !== 'string') throw new Error('Invalid API-key provider.')
    if (activeAudioSources.size > 0) throw new Error('Нельзя менять API-ключ во время записи.')
    removeApiKey(modelsCatalog, userConfigDirectory, providerId)
    soniox = undefined; openAiRealtime = undefined; deepgram = undefined; geminiLiveTranscribe = undefined
    return listApiKeyProviders(modelsCatalog, userConfigDirectory)
  })
  ipcMain.handle('keys:check', async (_event, providerId: unknown): Promise<ApiKeyCheckResult> => {
    if (typeof providerId !== 'string') return { state: 'provider-error' }
    return checkApiKey(providerId)
  })
  ipcMain.handle('permissions:request-microphone', async () => {
    if (process.platform !== 'darwin') return true

    const status = systemPreferences.getMediaAccessStatus('microphone')
    if (status === 'granted') return true
    if (status === 'denied' || status === 'restricted') return false
    return systemPreferences.askForMediaAccess('microphone')
  })
  ipcMain.handle('audio:start-source', (_event, source: unknown, inputSampleRateHz: unknown) => {
    assertAudioSource(source)
    assertSampleRate(inputSampleRateHz)
    beginSessionFor(source)
    startStt(source)
    return pcmPipeline.start(source)
  })
  ipcMain.handle('audio:stop-source', async (_event, source: unknown) => {
    assertAudioSource(source)
    soniox?.stop(source)
    openAiRealtime?.stop(source)
    deepgram?.stop(source)
    await geminiLiveTranscribe?.stop(source)
    stopSourceForSession(source)
    return pcmPipeline.stop(source)
  })
  ipcMain.handle('explanation:brief', async (_event, request: unknown) => {
    if (!isValidExplanationRequest(request)) return { ok: false, error: { code: 'ai.selectionMissing' } } satisfies ExplanationResponse
    return explanationResponse(() => explainSelection({ request, settings, catalog: modelsCatalog, configDirectory: userConfigDirectory, session: activeSession, sessionStore, answerHistory }))
  })
  ipcMain.handle('explanation:detailed', async (_event, answer: unknown) => {
    if (!isValidDetailedAnswer(answer)) return { ok: false, error: { code: 'ai.noBriefAnswer' } } satisfies ExplanationResponse
    return explanationResponse(() => explainDetailed({ answer, settings, catalog: modelsCatalog, configDirectory: userConfigDirectory, session: activeSession, sessionStore, answerHistory }))
  })
  ipcMain.handle('sessions:list', () => sessionStore?.listSessions() ?? [])
  ipcMain.handle('sessions:get', (_event, id: unknown) => { assertSessionId(id); return sessionStore?.getSession(id) ?? null })
  ipcMain.handle('sessions:resume', (_event, id: unknown) => {
    assertSessionId(id)
    if (activeAudioSources.size > 0 || !sessionStore) return null
    const switching = activeSession?.id !== id
    const resumed = sessionStore.switchSession(id, activeSession)
    if (resumed) { activeSession = resumed; recordingOpen = true; if (switching) answerHistory.clear() }
    return resumed ? sessionStore.getSession(id)?.session ?? null : null
  })
  ipcMain.handle('sessions:delete', (_event, id: unknown) => {
    assertSessionId(id)
    if (activeSession?.id === id) throw new Error('Нельзя удалить активную сессию.')
    sessionStore?.deleteSession(id)
  })
  ipcMain.handle('sessions:clear-history', () => sessionStore?.clearHistory())
  ipcMain.handle('sessions:finish-current', () => finishCurrentSession())
  ipcMain.on('audio:pcm', (event, source: unknown, pcm: unknown, inputSampleRateHz: unknown) => {
    try {
      assertAudioSource(source)
      assertSampleRate(inputSampleRateHz)
      if (!isValidPcm(pcm)) return
    } catch (error) {
      console.warn('Ignored invalid audio IPC payload:', error instanceof Error ? error.message : 'unknown validation error')
      return
    }
    const status = pcmPipeline.push(source, pcm, inputSampleRateHz)
    if (status) event.sender.send('audio:status', status)
  })
  ipcMain.handle('capture:start', (_event, source: unknown) => { assertAudioSource(source); return captureService.start(source) })
  ipcMain.handle('capture:stop', (_event, source: unknown) => { assertAudioSource(source); return captureService.stop(source) })
}

app.whenReady().then(() => {
  configureUpdater()
  const runtimeConfiguration = loadRuntimeConfiguration()
  settings = runtimeConfiguration.settings
  pcmPipeline = runtimeConfiguration.pipeline
  try {
    sessionStore = new SessionStore(join(app.getPath('userData'), 'ponywhisper.sqlite'), settings.sessionRetentionDays)
  } catch (error) {
    console.error('Local session storage is unavailable:', error)
  }
  registerIpc()
  createWindow()
  if (updaterEnabled) setTimeout(() => { void updater.checkForUpdates().catch(() => {}) }, 5000)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  // PonyWhisper has no menu-bar or background mode: closing its last window
  // means the user intends to finish the current application session on macOS
  // as well as on other platforms.
  app.quit()
})

let quitting = false
app.on('before-quit', (event) => {
  if (quitting) return
  event.preventDefault()
  quitting = true
  if (recordingOpen && activeSession && sessionStore) sessionStore.interrupt(activeSession)
  activeSession = undefined
  sessionStore?.close()
  sessionStore = undefined
  void captureService.stop('system').catch((error: unknown) => console.warn('Could not stop system-audio helper:', error)).finally(() => app.quit())
})
