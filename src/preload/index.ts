import { contextBridge, ipcRenderer } from 'electron'
import type { AppSettings, AudioMeter, AudioPipelineStatus, AudioSource, ExplanationRequest, ExplanationResponse, ModelKind, PonyWhisperApi, SavedSession, SessionDetails, SttStatus, TranscriptUpdate, UpdateStatus } from '../shared/contracts'

const api: PonyWhisperApi = {
  app: { bootstrap: () => ipcRenderer.invoke('app:bootstrap'), saveSettings: (settings: AppSettings) => ipcRenderer.invoke('app:save-settings', settings), openSupport: () => ipcRenderer.invoke('app:open-support') },
  updates: {
    getStatus: () => ipcRenderer.invoke('updates:status'),
    check: () => ipcRenderer.invoke('updates:check'),
    download: () => ipcRenderer.invoke('updates:download'),
    install: () => ipcRenderer.invoke('updates:install'),
    onStatus: (listener: (status: UpdateStatus) => void) => { const callback = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => listener(status); ipcRenderer.on('updates:status', callback); return () => ipcRenderer.removeListener('updates:status', callback) }
  },
  models: {
    list: (kind: ModelKind) => ipcRenderer.invoke('models:list', kind),
    check: (kind: ModelKind, modelId: string) => ipcRenderer.invoke('models:check', kind, modelId)
  },
  keys: {
    list: () => ipcRenderer.invoke('keys:list'),
    save: (providerId: string, value: string) => ipcRenderer.invoke('keys:save', providerId, value),
    remove: (providerId: string) => ipcRenderer.invoke('keys:remove', providerId),
    check: (providerId: string) => ipcRenderer.invoke('keys:check', providerId)
  },
  permissions: {
    requestMicrophone: () => ipcRenderer.invoke('permissions:request-microphone')
  },
  audio: {
    startSource: (source: AudioSource, inputSampleRateHz: number) => ipcRenderer.invoke('audio:start-source', source, inputSampleRateHz),
    stopSource: (source: AudioSource) => ipcRenderer.invoke('audio:stop-source', source),
    pushPcm: (source: AudioSource, pcm: ArrayBuffer, inputSampleRateHz: number) => {
      ipcRenderer.send('audio:pcm', source, pcm, inputSampleRateHz)
    },
    onStatus: (listener: (status: AudioPipelineStatus) => void) => {
      const callback = (_event: Electron.IpcRendererEvent, status: AudioPipelineStatus) => listener(status)
      ipcRenderer.on('audio:status', callback)
      return () => ipcRenderer.removeListener('audio:status', callback)
    }
  },
  stt: {
    onStatus: (listener: (status: SttStatus) => void) => {
      const callback = (_event: Electron.IpcRendererEvent, status: SttStatus) => listener(status)
      ipcRenderer.on('stt:status', callback)
      return () => ipcRenderer.removeListener('stt:status', callback)
    },
    onTranscript: (listener: (update: TranscriptUpdate) => void) => {
      const callback = (_event: Electron.IpcRendererEvent, update: TranscriptUpdate) => listener(update)
      ipcRenderer.on('stt:transcript', callback)
      return () => ipcRenderer.removeListener('stt:transcript', callback)
    }
  },
  explanation: {
    explain: (request: ExplanationRequest) => ipcRenderer.invoke('explanation:brief', request) as Promise<ExplanationResponse>,
    explainDetailed: (answer: string) => ipcRenderer.invoke('explanation:detailed', answer) as Promise<ExplanationResponse>
  },
  sessions: {
    list: () => ipcRenderer.invoke('sessions:list') as Promise<SavedSession[]>,
    get: (id: string) => ipcRenderer.invoke('sessions:get', id) as Promise<SessionDetails | null>,
    resume: (id: string) => ipcRenderer.invoke('sessions:resume', id) as Promise<SavedSession | null>,
    delete: (id: string) => ipcRenderer.invoke('sessions:delete', id) as Promise<void>,
    clearHistory: () => ipcRenderer.invoke('sessions:clear-history') as Promise<void>,
    finishCurrent: () => ipcRenderer.invoke('sessions:finish-current') as Promise<void>
  },
  capture: {
    start: (source: AudioSource) => ipcRenderer.invoke('capture:start', source),
    stop: (source: AudioSource) => ipcRenderer.invoke('capture:stop', source),
    onMeter: (listener: (meter: AudioMeter) => void) => {
      const callback = (_event: Electron.IpcRendererEvent, meter: AudioMeter) => listener(meter)
      ipcRenderer.on('capture:meter', callback)
      return () => ipcRenderer.removeListener('capture:meter', callback)
    }
  }
}

contextBridge.exposeInMainWorld('ponyWhisper', api)
