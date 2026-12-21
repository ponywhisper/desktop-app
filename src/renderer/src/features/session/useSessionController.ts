import { useState } from 'react'
import type { SavedSession } from '../../../../shared/contracts'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'
import { useAudioCapture } from '../audio/useAudioCapture'
import { downloadTextFile, sessionTranscriptFilename, sessionTranscriptText, sessionsTranscriptFilename, sessionsTranscriptText } from './session-export'

export type StopAction = 'pause' | 'finish' | null

/** Owns session lifecycle and history without coupling it to the application shell. */
export function useSessionController(onSessionCleared: () => void) {
  const audio = useAudioCapture()
  const client = usePonyWhisperClient()
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historySessions, setHistorySessions] = useState<SavedSession[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const [stopCanPause, setStopCanPause] = useState(false)
  const [stopAction, setStopAction] = useState<StopAction>(null)
  const [pendingSession, setPendingSession] = useState<SavedSession | null>(null)
  const [switchingSession, setSwitchingSession] = useState(false)

  const requestStopConfirmation = (): void => {
    // Capture the available actions at opening time. The audio state changes
    // while an action is running, but that must never mutate this dialog.
    setStopCanPause(audio.sessionState === 'active')
    setStopAction(null)
    setConfirmStop(true)
  }

  const closeStopConfirmation = (open: boolean): void => {
    if (stopAction) return
    setConfirmStop(open)
  }

  const openHistory = async (): Promise<void> => {
    setHistoryOpen(true)
    setHistoryLoading(true)
    try { setHistorySessions(await client.sessions.list()) } finally { setHistoryLoading(false) }
  }

  const resumeSession = async (savedSession: SavedSession): Promise<void> => {
    const resumed = await client.sessions.resume(savedSession.id)
    if (!resumed) return
    const details = await client.sessions.get(savedSession.id)
    if (!details) return
    audio.restoreTranscript(details.transcriptSegments)
    setHistoryOpen(false)
  }

  const requestResumeSession = async (savedSession: SavedSession): Promise<void> => {
    if (audio.sessionState === 'active') { setPendingSession(savedSession); return }
    await resumeSession(savedSession)
  }

  const confirmSwitchSession = async (): Promise<void> => {
    const savedSession = pendingSession
    if (!savedSession || switchingSession) return
    setSwitchingSession(true)
    try {
      await audio.stopSession()
      onSessionCleared()
      await resumeSession(savedSession)
      setPendingSession(null)
    } catch {
      // The audio hook restores a usable state and shows localized feedback.
      setPendingSession(null)
    } finally { setSwitchingSession(false) }
  }

  const deleteSession = async (savedSession: SavedSession): Promise<void> => {
    await client.sessions.delete(savedSession.id)
    setHistorySessions((current) => current.filter((item) => item.id !== savedSession.id))
  }

  const clearHistory = async (): Promise<void> => {
    await client.sessions.clearHistory()
    setHistorySessions((current) => current.filter((item) => item.status === 'active'))
  }

  const exportSessionTranscript = async (savedSession: SavedSession, speakers: { microphone: string; system: string }): Promise<void> => {
    const details = await client.sessions.get(savedSession.id)
    if (!details) throw new Error('Saved session was not found.')
    downloadTextFile(sessionTranscriptText(details, speakers), sessionTranscriptFilename(details))
  }

  const exportSessions = async (speakers: { microphone: string; system: string }): Promise<void> => {
    const details = await Promise.all(historySessions.map(async (session) => client.sessions.get(session.id)))
    const savedDetails = details.filter((item): item is NonNullable<typeof item> => item !== null)
    downloadTextFile(sessionsTranscriptText(savedDetails, speakers), sessionsTranscriptFilename())
  }

  const confirmStopSession = async (): Promise<void> => {
    if (stopAction) return
    setStopAction('finish')
    try {
      await audio.stopSession()
      onSessionCleared()
      setConfirmStop(false)
    } catch {
      setConfirmStop(false)
    } finally { setStopAction(null) }
  }

  const pauseFromStopConfirmation = async (): Promise<void> => {
    if (stopAction) return
    setStopAction('pause')
    try {
      await audio.pauseSession()
      setConfirmStop(false)
    } catch {
      setConfirmStop(false)
    } finally { setStopAction(null) }
  }

  return {
    audio,
    historyOpen,
    historySessions,
    historyLoading,
    confirmStop,
    stopCanPause,
    stopAction,
    pendingSession,
    switchingSession,
    openHistory,
    setHistoryOpen,
    requestStopConfirmation,
    closeStopConfirmation,
    setPendingSession,
    requestResumeSession,
    deleteSession,
    clearHistory,
    exportSessionTranscript,
    exportSessions,
    confirmSwitchSession,
    confirmStopSession,
    pauseFromStopConfirmation
  }
}
