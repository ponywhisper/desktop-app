import { useEffect, useRef, useState } from 'react'
import type { AppBootstrap, AppSettings, AudioMeter, AudioPipelineStatus, AudioSource, SavedTranscriptSegment, SttStatus, TranscriptUpdate } from '../../../../shared/contracts'
import { initialMeters } from '../../../../shared/defaults'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'
import { BrowserMediaCapture } from './lib/browser-media-capture'
import { AudioCaptureError } from './lib/audio-capture-error'
import { audioErrorText } from './lib/audio-error-text'
import { SttConnectionNotices } from './lib/stt-connection-notices'
import { MicrophoneCapture } from './lib/microphone-capture'
import { applyTranscriptUpdate, emptyTranscriptTexts, restoreTranscriptSegments, type TranscriptSegment } from './lib/transcript-state'
import { copy } from '../../lib/i18n'

type ChannelState = Record<AudioSource, boolean>
export type { TranscriptSegment } from './lib/transcript-state'
export type SessionState = 'idle' | 'starting' | 'active' | 'stopping' | 'paused'

/** Coordinates a session and its independent Mute controls without leaking host APIs into UI components. */
export function useAudioCapture() {
  const client = usePonyWhisperClient()
  const [bootstrap, setBootstrap] = useState<AppBootstrap | null>(null)
  const [meters, setMeters] = useState<AudioMeter[]>(initialMeters)
  const [channelEnabled, setChannelEnabled] = useState<ChannelState>({ microphone: true, system: true })
  const [sessionState, setSessionState] = useState<SessionState>('idle')
  const [pipelineStatuses, setPipelineStatuses] = useState<Partial<Record<AudioSource, AudioPipelineStatus>>>({})
  const [sttStatuses, setSttStatuses] = useState<Partial<Record<AudioSource, SttStatus>>>({})
  const [transcripts, setTranscripts] = useState<Record<AudioSource, TranscriptUpdate>>({ microphone: { source: 'microphone', finalText: '', interimText: '' }, system: { source: 'system', finalText: '', interimText: '' } })
  const [timeline, setTimeline] = useState<TranscriptSegment[]>([])
  const [interimSequences, setInterimSequences] = useState<Record<AudioSource, number | null>>({ microphone: null, system: null })
  const [error, setError] = useState<string | null>(null)
  const [connectionNotice, setConnectionNotice] = useState<'lost' | 'restored' | 'closing' | null>(null)
  const microphone = useRef(new MicrophoneCapture())
  const browserAudio = useRef(new BrowserMediaCapture())
  const finalTexts = useRef<Record<AudioSource, string>>(emptyTranscriptTexts())
  const providerFinalTexts = useRef<Record<AudioSource, string | null>>({ microphone: null, system: null })
  const timelineEntries = useRef<TranscriptSegment[]>([])
  const transcriptSequence = useRef(0)
  const acceptsTranscript = useRef<Record<AudioSource, boolean>>({ microphone: false, system: false })
  const activeCopy = copy[bootstrap?.settings.interfaceLanguage ?? 'English']
  const activeCopyRef = useRef(activeCopy)
  activeCopyRef.current = activeCopy
  const sttConnectionNotices = useRef(new SttConnectionNotices())
  const connectionNoticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const updateMeter = (meter: AudioMeter): void => setMeters((current) => current.map((item) => item.source === meter.source ? meter : item))
  const updateSettings = (settings: AppSettings): void => setBootstrap((current) => current ? { ...current, settings } : current)
  const clearConnectionNotice = (): void => {
    if (connectionNoticeTimer.current) clearTimeout(connectionNoticeTimer.current)
    connectionNoticeTimer.current = undefined
    setConnectionNotice(null)
  }

  useEffect(() => {
    const unsubscribePipeline = client.audio.onStatus((status) => setPipelineStatuses((current) => ({ ...current, [status.source]: status })))
    const unsubscribeStt = client.stt.onStatus((status) => {
      setSttStatuses((current) => ({ ...current, [status.source]: status }))
      const notice = sttConnectionNotices.current.update(status.source, status.state)
      if (notice === 'lost') {
        if (connectionNoticeTimer.current) clearTimeout(connectionNoticeTimer.current)
        setConnectionNotice('lost')
      }
      if (notice === 'restored') {
        setConnectionNotice('restored')
        connectionNoticeTimer.current = setTimeout(() => {
          setConnectionNotice('closing')
          connectionNoticeTimer.current = setTimeout(() => setConnectionNotice(null), 240)
        }, 1_000)
      }
    })
    const unsubscribeMeter = client.capture.onMeter((meter) => {
      updateMeter(meter)
      if (meter.state === 'error') setError(audioErrorText(new Error(meter.error), activeCopyRef.current, activeCopyRef.current.audioErrorSessionStartFailed))
    })
    const unsubscribeTranscript = client.stt.onTranscript((update) => {
      if (!acceptsTranscript.current[update.source]) return
      const sequence = ++transcriptSequence.current
      const previousFinal = finalTexts.current[update.source]
      const result = applyTranscriptUpdate({ previousFinal, previousProviderFinal: providerFinalTexts.current[update.source], previousTimelineSource: timelineEntries.current.at(-1)?.source, sequence, update })
      const nextTimeline = result.segment ? [...timelineEntries.current, result.segment] : timelineEntries.current
      timelineEntries.current = nextTimeline
      providerFinalTexts.current[update.source] = result.providerFinalText
      finalTexts.current[update.source] = result.finalText
      setTimeline(nextTimeline)
      setInterimSequences((current) => ({ ...current, [update.source]: update.interimText ? sequence : null }))
      setTranscripts((transcriptState) => ({ ...transcriptState, [update.source]: { ...update, finalText: result.finalText } }))
    })
    void client.app.bootstrap().then((data) => { setBootstrap(data); setMeters(data.meters) }).catch(() => setError(activeCopy.audioErrorDesktopUnavailable))
    return () => { unsubscribePipeline(); unsubscribeStt(); unsubscribeTranscript(); unsubscribeMeter(); if (connectionNoticeTimer.current) clearTimeout(connectionNoticeTimer.current); void microphone.current.stop(); void client.capture.stop('system'); void browserAudio.current.stop('microphone'); void browserAudio.current.stop('system') }
  }, [client])

  const startSource = async (source: AudioSource): Promise<void> => {
    const current = meters.find((meter) => meter.source === source)
    if (current?.state === 'capturing') return
    if (client.runtime === 'electron' && source === 'system') {
      const status = await client.audio.startSource(source, 48_000)
      try {
        const meter = await client.capture.start(source)
        updateMeter(meter)
      } catch (cause) {
        await client.audio.stopSource(source)
        throw cause
      }
      providerFinalTexts.current[source] = null
      acceptsTranscript.current[source] = true
      setPipelineStatuses((currentStatuses) => ({ ...currentStatuses, [source]: status }))
      return
    }
    const meter = client.runtime === 'browser'
      ? await browserAudio.current.start(source, updateMeter, (pcm, rate) => client.audio.pushPcm(source, pcm, rate))
      : source === 'microphone'
        ? await startMicrophone()
        : await client.capture.start('system')
    updateMeter(meter)
    const status = await client.audio.startSource(source, meter.sampleRateHz ?? 48_000)
    // Soniox opens a fresh stream after a muted channel is enabled again. Its final text
    // starts from zero, while the renderer deliberately keeps the session history.
    providerFinalTexts.current[source] = null
    acceptsTranscript.current[source] = true
    setPipelineStatuses((currentStatuses) => ({ ...currentStatuses, [source]: status }))
  }

  const startMicrophone = async (): Promise<AudioMeter> => {
    if (!await client.permissions.requestMicrophone()) throw new AudioCaptureError('microphonePermissionDenied')
    return microphone.current.start(updateMeter, bootstrap?.settings.audioMode ?? 'headphones', (pcm, rate) => client.audio.pushPcm('microphone', pcm, rate))
  }

  const stopSource = async (source: AudioSource): Promise<void> => {
    // A provider can still emit a final frame while its WebSocket is closing.
    // Never let that late frame repopulate a paused or finished live transcript.
    acceptsTranscript.current[source] = false
    const current = meters.find((meter) => meter.source === source)
    if (current?.state === 'capturing') {
      const meter = client.runtime === 'browser'
        ? await browserAudio.current.stop(source)
        : source === 'microphone'
          ? await microphone.current.stop()
          : await client.capture.stop('system')
      updateMeter(meter)
    }
    // Retry pipeline shutdown even if capture stopped during a previous attempt.
    const status = await client.audio.stopSource(source)
    setPipelineStatuses((currentStatuses) => ({ ...currentStatuses, [source]: status }))
  }

  /** Changes Mute. Before a session it only changes the intended channel state. */
  const toggleChannel = async (source: AudioSource): Promise<void> => {
    const nextEnabled = !channelEnabled[source]
    setChannelEnabled((current) => ({ ...current, [source]: nextEnabled }))
    if (sessionState !== 'active') return
    try {
      if (nextEnabled) await startSource(source)
      else await stopSource(source)
    } catch (cause: unknown) {
      setChannelEnabled((current) => ({ ...current, [source]: !nextEnabled }))
      setError(audioErrorText(cause, activeCopy, activeCopy.audioErrorChannelChangeFailed))
    }
  }

  const playSession = async (): Promise<void> => {
    const wasPaused = sessionState === 'paused'
    try {
      if (sessionState === 'active') return
      setSessionState('starting')
      if (sessionState === 'idle') {
        sttConnectionNotices.current.reset()
        clearConnectionNotice()
        acceptsTranscript.current = { microphone: false, system: false }
        finalTexts.current = emptyTranscriptTexts()
        providerFinalTexts.current = { microphone: null, system: null }
        timelineEntries.current = []
        transcriptSequence.current = 0
        setTimeline([])
        setInterimSequences({ microphone: null, system: null })
        setTranscripts({ microphone: { source: 'microphone', finalText: '', interimText: '' }, system: { source: 'system', finalText: '', interimText: '' } })
      }
      for (const source of ['microphone', 'system'] as const) if (channelEnabled[source]) await startSource(source)
      setSessionState('active')
    } catch (cause: unknown) {
      await Promise.allSettled((['microphone', 'system'] as const).map(stopSource))
      if (!wasPaused) {
        try { await client.sessions.finishCurrent() } catch { /* Preserve the original capture failure for the user. */ }
      }
      setError(audioErrorText(cause, activeCopy, activeCopy.audioErrorSessionStartFailed))
      setSessionState(wasPaused ? 'paused' : 'idle')
    }
  }

  const pauseSession = async (): Promise<void> => {
    if (sessionState !== 'active') return
    setSessionState('stopping')
    try {
      const results = await Promise.allSettled((['microphone', 'system'] as const).map(stopSource))
      const failed = results.find((result) => result.status === 'rejected')
      if (failed?.status === 'rejected') throw failed.reason
      sttConnectionNotices.current.reset()
      clearConnectionNotice()
      setError(null)
      setSessionState('paused')
    } catch (cause) {
      setError(audioErrorText(cause, activeCopy, activeCopy.audioErrorChannelChangeFailed))
      setSessionState('active')
      throw cause
    }
  }

  const stopSession = async (): Promise<void> => {
    if (sessionState === 'idle') return
    // Block in-flight provider frames immediately, including when a pause already
    // stopped the local capture before the user chooses to finish the session.
    acceptsTranscript.current = { microphone: false, system: false }
    setSessionState('stopping')
    let captureStopped = sessionState === 'paused'
    try {
      if (sessionState === 'active') {
        const results = await Promise.allSettled((['microphone', 'system'] as const).map(stopSource))
        const failed = results.find((result) => result.status === 'rejected')
        if (failed?.status === 'rejected') throw failed.reason
        captureStopped = true
      }
      await client.sessions.finishCurrent()
      finalTexts.current = emptyTranscriptTexts()
      providerFinalTexts.current = { microphone: null, system: null }
      timelineEntries.current = []
      transcriptSequence.current = 0
      setTimeline([])
      setInterimSequences({ microphone: null, system: null })
      setTranscripts({ microphone: { source: 'microphone', finalText: '', interimText: '' }, system: { source: 'system', finalText: '', interimText: '' } })
      setError(null)
      setSessionState('idle')
      sttConnectionNotices.current.reset()
      clearConnectionNotice()
    } catch (cause) {
      setError(audioErrorText(cause, activeCopy, activeCopy.audioErrorChannelChangeFailed))
      setSessionState(captureStopped ? 'paused' : 'active')
      throw cause
    }
  }

  const restoreTranscript = (segments: SavedTranscriptSegment[]): void => {
    acceptsTranscript.current = { microphone: false, system: false }
    const restored = restoreTranscriptSegments(segments)
    finalTexts.current = restored.texts
    providerFinalTexts.current = { microphone: null, system: null }
    timelineEntries.current = restored.timeline
    transcriptSequence.current = Math.max(0, ...segments.map((segment) => segment.sequence))
    setTimeline(restored.timeline)
    setInterimSequences({ microphone: null, system: null })
    setTranscripts({ microphone: { source: 'microphone', finalText: restored.texts.microphone, interimText: '' }, system: { source: 'system', finalText: restored.texts.system, interimText: '' } })
    setError(null)
    setSessionState('paused')
  }

  return { bootstrap, channelEnabled, meters, pipelineStatuses, sttStatuses, timeline, transcripts, interimSequences, error, connectionNotice, toggleChannel, playSession, pauseSession, stopSession, restoreTranscript, updateSettings, sessionState }
}
