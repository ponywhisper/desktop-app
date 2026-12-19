export type AudioSource = 'microphone' | 'system'

export type CaptureState = 'idle' | 'requesting-permission' | 'capturing' | 'error'

export type AudioMeter = {
  source: AudioSource
  state: CaptureState
  level: number
  sampleRateHz?: number
  channels?: number
  error?: string
}

export type PcmEncoding = 'pcm_f32le' | 'pcm_s16le'

export type PcmFormat = {
  sampleRateHz: number
  channels: 1
  encoding: PcmEncoding
  chunkMs: number
}

export type AudioPipelineState = 'waiting' | 'forwarding' | 'echo-gated'

export type AudioPipelineStatus = {
  source: AudioSource
  state: AudioPipelineState
  inputLevel: number
  targetFormat: PcmFormat
  chunksForwarded: number
  chunksGated: number
}

export type SttConnectionState = 'idle' | 'connecting' | 'streaming' | 'reconnecting' | 'error'

export type SttStatus = {
  source: AudioSource
  provider: 'soniox' | 'openai' | 'deepgram' | 'google'
  state: SttConnectionState
  message?: string
}

export type TranscriptUpdate = {
  source: AudioSource
  finalText: string
  interimText: string
  /** Newly finalized raw Soniox text, if this update committed one. */
  finalDelta?: string
}

export type ExplanationRequest = {
  source: AudioSource
  anchor: string
  wordIndex: number
  transcriptText: string
}

export type ExplanationResult = {
  anchor: string
  context: string
  answer: string
}

/** Stable, localizable failures returned by the explanation IPC boundary. */
export type ExplanationErrorCode =
  | 'ai.highDemand'
  | 'ai.rateLimited'
  | 'ai.invalidCredentials'
  | 'ai.modelUnavailable'
  | 'ai.outputLimit'
  | 'ai.selectionMissing'
  | 'ai.noBriefAnswer'
  | 'ai.transcriptTooLarge'
  | 'ai.configuration'
  | 'ai.unavailable'

export type ExplanationResponse =
  | { ok: true; result: ExplanationResult }
  | { ok: false; error: { code: ExplanationErrorCode } }

export type AudioMode = 'speakers' | 'headphones'

export type AppSettings = {
  /** Marks that the initial language and appearance setup was completed. */
  onboardingCompleted: boolean
  interfaceLanguage: 'Russian' | 'English' | 'zh-CN' | 'es' | 'pt-BR' | 'de' | 'ja' | 'tr' | 'th' | 'vi' | 'id' | 'fr' | 'it' | 'pl' | 'ro' | 'nl' | 'ko'
  conversationLanguage: string
  topic: string
  briefStyle: string
  detailedStyle: string
  saveSession: boolean
  audioMode: AudioMode
  contextWordsBefore: number
  contextWordsAfter: number
  previousAnswersCount: number
  briefMaxSentences: number
  detailedMaxSentences: number
  maxWordsPerSentence: number
  briefMaxOutputTokens: number
  detailedMaxOutputTokens: number
  sessionRetentionDays: number
  aimodels: {
    stt: { modelId: string; modeId: string }
    base: { modelId: string; modeId: string }
  }
}

export type AppBootstrap = {
  platform: string
  settings: AppSettings
  meters: AudioMeter[]
}

/** Public model metadata; API keys never cross the process boundary. */
export type ModelKind = 'stt' | 'base'
export type ModelOption = { id: string; label: string; provider: string; kind: ModelKind }
/** Public key metadata. The secret itself never crosses the main-process boundary. */
export type ApiKeyProvider = { id: string; label: string; configured: boolean }
export type ApiKeyCheckResult = { state: 'available' | 'invalid-key' | 'offline' | 'rate-limited' | 'provider-error' }
export type ModelCheckResult =
  | { state: 'missing-key'; provider: string }
  | { state: 'available' }
  | { state: 'invalid-key' }
  | { state: 'unavailable' }
  | { state: 'offline' }
  | { state: 'rate-limited' }
  | { state: 'provider-error' }


export type SessionStatus = 'active' | 'finished' | 'interrupted'

export type SavedSession = {
  id: string
  title: string
  startedAt: string
  endedAt?: string
  audioMode: AudioMode
  status: SessionStatus
  segmentCount: number
  preview?: string
}

export type SavedTranscriptSegment = {
  id: string
  sessionId: string
  sequence: number
  source: AudioSource
  text: string
  createdAt: string
}

export type SessionDetails = {
  session: SavedSession
  transcriptSegments: SavedTranscriptSegment[]
  gptAnswers: ExplanationResult[]
}

export type UpdateStatus = {
  state: 'unavailable' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error'
  currentVersion: string
  availableVersion?: string
  progress?: number
}

export type PonyWhisperApi = {
  app: { bootstrap(): Promise<AppBootstrap>; saveSettings(settings: AppSettings): Promise<AppSettings>; openSupport(): Promise<boolean> }
  updates: { getStatus(): Promise<UpdateStatus>; check(): Promise<void>; download(): Promise<void>; install(): Promise<boolean>; onStatus(listener: (status: UpdateStatus) => void): () => void }
  models: {
    list(kind: ModelKind): Promise<ModelOption[]>
    check(kind: ModelKind, modelId: string): Promise<ModelCheckResult>
  }
  keys: {
    list(): Promise<ApiKeyProvider[]>
    save(providerId: string, value: string): Promise<ApiKeyProvider[]>
    remove(providerId: string): Promise<ApiKeyProvider[]>
    check(providerId: string): Promise<ApiKeyCheckResult>
  }
  permissions: {
    requestMicrophone(): Promise<boolean>
  }
  audio: {
    startSource(source: AudioSource, inputSampleRateHz: number): Promise<AudioPipelineStatus>
    stopSource(source: AudioSource): Promise<AudioPipelineStatus>
    pushPcm(source: AudioSource, pcm: ArrayBuffer, inputSampleRateHz: number): void
    onStatus(listener: (status: AudioPipelineStatus) => void): () => void
  }
  stt: {
    onStatus(listener: (status: SttStatus) => void): () => void
    onTranscript(listener: (update: TranscriptUpdate) => void): () => void
  }
  explanation: {
    explain(request: ExplanationRequest): Promise<ExplanationResponse>
    explainDetailed(answer: string): Promise<ExplanationResponse>
  }
  sessions: {
    list(): Promise<SavedSession[]>
    get(id: string): Promise<SessionDetails | null>
    resume(id: string): Promise<SavedSession | null>
    delete(id: string): Promise<void>
    clearHistory(): Promise<void>
    finishCurrent(): Promise<void>
  }
  capture: {
    start(source: AudioSource): Promise<AudioMeter>
    stop(source: AudioSource): Promise<AudioMeter>
    onMeter(listener: (meter: AudioMeter) => void): () => void
  }
}
