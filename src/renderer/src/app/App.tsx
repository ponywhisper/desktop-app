import { FileText, Heart, Lightbulb, ListVideo, MessagesSquare, MessageSquare, SlidersHorizontal, Wifi, WifiOff, type LucideIcon } from 'lucide-react'
import { type ReactElement, useEffect, useMemo, useState } from 'react'
import type { AppSettings, ExplanationErrorCode } from '../../../shared/contracts'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../components/ui/resizable'
import { Toaster } from '../components/ui/toast'
import { Tooltip } from '../components/ui/tooltip'
import { toast } from '../components/ui/toast'
import { ExplanationPanel } from '../features/explanation/ExplanationPanel'
import { useExplanation } from '../features/explanation/useExplanation'
import { SessionConfirmationDialogs } from '../features/session/SessionConfirmationDialogs'
import { SessionControls } from '../features/session/SessionControls'
import { SessionHistoryDialog } from '../features/session/SessionHistoryDialog'
import { useSessionController } from '../features/session/useSessionController'
import { useModelReadiness } from '../features/session/useModelReadiness'
import { SettingsDialog } from '../features/settings/SettingsDialog'
import { hasAvailableUpdate, visualMockUpdateStatus } from '../features/settings/update-status'
import { WelcomeDialog } from '../features/onboarding/WelcomeDialog'
import { TranscriptWorkspace, type TranscriptWordSelection } from '../features/transcript/TranscriptWorkspace'
import { copy, type Copy, type InterfaceLanguage } from '../lib/i18n'
import { useThemeMode } from '../lib/theme'
import { usePonyWhisperClient } from '../platform/PonyWhisperProvider'
import { screenshotTranscript } from './screenshot-demo'

/** Composes shell layout and independent product features. */
export function App(): ReactElement {
  const screenshotDemo = import.meta.env.VITE_SCREENSHOT_DEMO === 'true'
  const [demoState, setDemoState] = useState<'idle' | 'active' | 'paused'>('idle')
  const [demoLevel, setDemoLevel] = useState(0.2)
  const [demoChannels, setDemoChannels] = useState({ microphone: true, system: true })
  const welcomePreviewEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).has('welcome-preview')
  const [transcriptMode, setTranscriptMode] = useState<'combined' | 'separate'>('separate')
  const [dialog, setDialog] = useState<'settings' | null>(null)
  const [settingsSection, setSettingsSection] = useState<'general' | 'models'>('general')
  const [savedSettings, setSavedSettings] = useState<AppSettings | undefined>()
  const [modelReadinessRevision, setModelReadinessRevision] = useState(0)
  const [selectedWord, setSelectedWord] = useState<TranscriptWordSelection | null>(null)
  const [welcomeOpen, setWelcomeOpen] = useState(welcomePreviewEnabled)
  const [welcomeInterfaceLanguage, setWelcomeInterfaceLanguage] = useState<InterfaceLanguage>('English')
  const [welcomeSaving, setWelcomeSaving] = useState(false)
  const { themeMode, setThemeMode } = useThemeMode()
  const client = usePonyWhisperClient()
  const [updateStatus, setUpdateStatus] = useState(visualMockUpdateStatus)
  useEffect(() => {
    let changed = false
    let active = true
    const unsubscribe = client.updates.onStatus((status) => { changed = true; if (active) setUpdateStatus(status) })
    void client.updates.getStatus().then((status) => { if (active && !changed) setUpdateStatus(status) }).catch(() => {})
    return () => { active = false; unsubscribe() }
  }, [client])
  const explanation = useExplanation()
  const session = useSessionController(() => { setSelectedWord(null); explanation.clear() })
  const { audio } = session
  const appSettings = savedSettings ?? audio.bootstrap?.settings
  const language = (appSettings?.interfaceLanguage ?? 'English') as InterfaceLanguage
  const t = copy[language]
  const demo = useMemo(() => screenshotTranscript(language), [language])
  useEffect(() => { if (!screenshotDemo || demoState !== 'active') return; const timer = setInterval(() => setDemoLevel(0.08 + Math.random() * 0.35), 240); return () => clearInterval(timer) }, [screenshotDemo, demoState])
  useEffect(() => { if (screenshotDemo) { setSelectedWord(null); explanation.clear() } }, [screenshotDemo, language])
  useEffect(() => {
    const language = welcomeOpen ? welcomeInterfaceLanguage : appSettings?.interfaceLanguage ?? 'English'
    document.documentElement.lang = language === 'Russian' ? 'ru' : language === 'zh-CN' ? 'zh-CN' : language === 'es' ? 'es' : language === 'pt-BR' ? 'pt-BR' : language === 'de' ? 'de' : language === 'ja' ? 'ja' : language === 'tr' ? 'tr' : language === 'th' ? 'th' : language === 'vi' ? 'vi' : language === 'id' ? 'id' : language === 'fr' ? 'fr' : language === 'it' ? 'it' : language === 'pl' ? 'pl' : language === 'ro' ? 'ro' : language === 'nl' ? 'nl' : language === 'ko' ? 'ko' : 'en'
  }, [welcomeOpen, welcomeInterfaceLanguage, appSettings?.interfaceLanguage])
  const modelReadiness = useModelReadiness(appSettings, modelReadinessRevision)
  const openSettings = (section: 'general' | 'models' = 'general'): void => { setSettingsSection(section); setDialog('settings') }
  const openSupport = async (): Promise<void> => {
    try { if (!await client.app.openSupport()) toast.error(t.supportOpenError) } catch { toast.error(t.supportOpenError) }
  }
  const selectWord = (selection: TranscriptWordSelection | null): void => { setSelectedWord(selection); if (selection) void explanation.explain(selection); else explanation.clear() }
  const transcriptEmptyLabel = audio.sessionState === 'idle' ? t.startSessionHint : audio.sessionState === 'paused' ? t.transcriptPaused : t.waitingForSpeech
  const briefError = explanationErrorText(t, explanation.brief.error)
  const detailedError = explanationErrorText(t, explanation.detailed.error)
  useEffect(() => {
    if (!audio.bootstrap) return
    setWelcomeInterfaceLanguage(audio.bootstrap.settings.interfaceLanguage)
    if (welcomePreviewEnabled || !audio.bootstrap.settings.onboardingCompleted) setWelcomeOpen(true)
  }, [audio.bootstrap, welcomePreviewEnabled])
  const completeWelcome = async (): Promise<void> => {
    if (!appSettings || welcomeSaving) return
    setWelcomeSaving(true)
    try {
      const next = await client.app.saveSettings({ ...appSettings, interfaceLanguage: welcomeInterfaceLanguage, conversationLanguage: appSettings.onboardingCompleted ? appSettings.conversationLanguage : welcomeInterfaceLanguage === 'Russian' ? 'ru' : welcomeInterfaceLanguage === 'zh-CN' ? 'zh' : welcomeInterfaceLanguage === 'es' ? 'es' : welcomeInterfaceLanguage === 'pt-BR' ? 'pt-BR' : welcomeInterfaceLanguage === 'de' ? 'de' : welcomeInterfaceLanguage === 'ja' ? 'ja' : welcomeInterfaceLanguage === 'tr' ? 'tr' : welcomeInterfaceLanguage === 'th' ? 'th' : welcomeInterfaceLanguage === 'vi' ? 'vi' : welcomeInterfaceLanguage === 'id' ? 'id' : welcomeInterfaceLanguage === 'fr' ? 'fr' : welcomeInterfaceLanguage === 'it' ? 'it' : welcomeInterfaceLanguage === 'pl' ? 'pl' : welcomeInterfaceLanguage === 'ro' ? 'ro' : welcomeInterfaceLanguage === 'nl' ? 'nl' : welcomeInterfaceLanguage === 'ko' ? 'ko' : 'en', onboardingCompleted: true })
      setSavedSettings(next)
      audio.updateSettings(next)
      setWelcomeOpen(false)
    } catch {
      toast.error(copy[welcomeInterfaceLanguage].settingsSaveError)
    } finally {
      setWelcomeSaving(false)
    }
  }

  return <main className="relative flex h-dvh flex-col overflow-hidden bg-ui-window transition-colors duration-500">
    <header className="card-header-surface z-30 flex h-14 shrink-0 items-center border-b border-ui-border px-5 py-2 sm:px-8"><div className="mx-auto grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center">
      <SessionControls copy={t} state={screenshotDemo ? demoState : audio.sessionState} readiness={screenshotDemo ? 'ready' : modelReadiness} onPlay={() => screenshotDemo ? setDemoState('active') : void audio.playSession()} onPause={() => screenshotDemo ? setDemoState('paused') : void audio.pauseSession().catch(() => {})} onRequestStop={() => screenshotDemo ? setDemoState('idle') : session.requestStopConfirmation()} onOpenModels={() => openSettings('models')} />
      <div className="flex items-center overflow-hidden rounded-lg border border-ui-border bg-ui-control divide-x divide-ui-border"><ModeButton active={transcriptMode === 'combined'} onClick={() => setTranscriptMode('combined')} Icon={MessageSquare}>{t.singleWindow}</ModeButton><ModeButton active={transcriptMode === 'separate'} onClick={() => setTranscriptMode('separate')} Icon={MessagesSquare}>{t.twoWindows}</ModeButton></div>
      <div className="flex justify-self-end items-center gap-1"><IconButton label={t.history} onClick={() => void session.openHistory()} Icon={ListVideo} /><IconButton label={t.settings} onClick={() => openSettings()} Icon={SlidersHorizontal} hasNotification={hasAvailableUpdate(updateStatus)} /><span aria-hidden="true" className="mx-1 h-5 w-px bg-ui-border" /><IconButton label={t.support} onClick={() => void openSupport()} Icon={Heart} iconClassName="text-ui-text group-hover:fill-current group-hover:text-ui-danger" /></div>
    </div></header>
    <div className="relative z-10 flex min-h-0 flex-1 flex-col px-5 py-3 sm:px-8"><ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1" aria-label={t.combinedTranscripts}><ResizablePanel defaultSize="60%" minSize="25%" style={{ overflow: 'visible' }}><TranscriptWorkspace channelEnabled={screenshotDemo ? demoChannels : audio.channelEnabled} mode={transcriptMode} meters={screenshotDemo ? [{ source: 'microphone', state: demoState === 'active' && demoChannels.microphone ? 'capturing' : 'idle', level: demoLevel }, { source: 'system', state: demoState === 'active' && demoChannels.system ? 'capturing' : 'idle', level: demoLevel * 0.7 }] : audio.meters} timeline={screenshotDemo ? demo.timeline : audio.timeline} transcripts={screenshotDemo ? demo.transcripts : audio.transcripts} interimSequences={audio.interimSequences} onToggleChannel={screenshotDemo ? async (source) => setDemoChannels((current) => ({ ...current, [source]: !current[source] })) : audio.toggleChannel} selectedWord={selectedWord} onWordSelect={selectWord} emptyLabel={transcriptEmptyLabel} copy={t} /></ResizablePanel><ResizableHandle /><ResizablePanel defaultSize="17%" minSize="8%" style={{ overflow: 'visible' }}><ExplanationPanel title={t.briefHint} actionLabel={t.details} Icon={Lightbulb} answer={explanation.brief.answer} error={briefError} loading={explanation.brief.loading} emptyLabel={explanation.brief.loading ? t.explaining : t.waitingSelection} onAction={() => void explanation.explainDetailed()} retryLabel={t.retry} onRetry={explanation.brief.error === 'ai.highDemand' ? () => void explanation.retryBrief() : undefined} /></ResizablePanel><ResizableHandle /><ResizablePanel defaultSize="23%" minSize="12%" style={{ overflow: 'visible' }}><ExplanationPanel title={t.detailedHint} Icon={FileText} answer={explanation.detailed.answer} error={detailedError} loading={explanation.detailed.loading} emptyLabel={explanation.detailed.loading ? t.explaining : t.pressDetails} retryLabel={t.retry} onRetry={explanation.detailed.error === 'ai.highDemand' ? () => void explanation.retryDetailed() : undefined} /></ResizablePanel></ResizablePanelGroup><ConnectionStatusBanner status={audio.connectionNotice} copy={t} />{audio.error ? <p className="mt-3 rounded-xl border border-ui-danger/60 bg-ui-danger/10 px-4 py-3 text-sm text-ui-danger">{audio.error}</p> : null}</div>
    <SettingsDialog open={dialog === 'settings'} onOpenChange={(open) => !open && setDialog(null)} copy={t} settings={appSettings} themeMode={themeMode} onThemeModeChange={setThemeMode} initialSection={settingsSection} onSettingsSaved={(next) => { setSavedSettings(next); audio.updateSettings(next) }} onKeysChanged={() => setModelReadinessRevision((value) => value + 1)} settingsLocked={audio.sessionState !== 'idle' && audio.sessionState !== 'paused'} updateStatus={updateStatus} updateInstallBlocked={audio.sessionState !== 'idle'} />
    <SessionHistoryDialog open={session.historyOpen} onOpenChange={session.setHistoryOpen} sessions={session.historySessions} loading={session.historyLoading} allowActiveResume={audio.sessionState === 'paused'} onResume={session.requestResumeSession} onDelete={session.deleteSession} onClear={session.clearHistory} onExportSession={(savedSession) => session.exportSessionTranscript(savedSession, { microphone: t.you, system: t.participant })} onExportAll={() => session.exportSessions({ microphone: t.you, system: t.participant })} copy={t} />
    <SessionConfirmationDialogs confirmStop={session.confirmStop} stopCanPause={session.stopCanPause} stopAction={session.stopAction} pendingSession={session.pendingSession} switchingSession={session.switchingSession} setConfirmStop={session.closeStopConfirmation} setPendingSession={session.setPendingSession} onConfirmStop={session.confirmStopSession} onPauseStop={session.pauseFromStopConfirmation} onConfirmSwitch={session.confirmSwitchSession} copy={t} />
    <WelcomeDialog open={welcomeOpen} interfaceLanguage={welcomeInterfaceLanguage} themeMode={themeMode} saving={welcomeSaving} onInterfaceLanguageChange={setWelcomeInterfaceLanguage} onThemeModeChange={setThemeMode} onComplete={completeWelcome} />
    <Toaster />
  </main>
}

function ConnectionStatusBanner({ status, copy }: { status: 'lost' | 'restored' | 'closing' | null; copy: Copy }): ReactElement {
  const visible = status === 'lost' || status === 'restored'
  const restored = status === 'restored' || status === 'closing'
  return <div className={`overflow-hidden transition-[height,margin] duration-200 ${status ? 'mt-3 h-12' : 'm-0 h-0'}`} aria-live="polite">
    <div role="status" className={`flex h-12 items-center gap-2 rounded-xl border px-4 text-sm transition-all duration-200 ${visible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'} ${restored ? 'border-ui-success/60 bg-ui-success/10 text-ui-success' : 'border-ui-danger/60 bg-ui-danger/10 text-ui-danger'}`}>
      {restored ? <Wifi className="size-4 shrink-0" aria-hidden="true" /> : <WifiOff className="size-4 shrink-0" aria-hidden="true" />}
      {restored ? copy.sttConnectionRestored : copy.sttConnectionLost}
    </div>
  </div>
}

function explanationErrorText(t: Copy, code: ExplanationErrorCode | null): string | null {
  if (!code) return null
  return { 'ai.highDemand': t.aiHighDemand, 'ai.rateLimited': t.aiRateLimited, 'ai.invalidCredentials': t.aiInvalidCredentials, 'ai.modelUnavailable': t.aiModelUnavailable, 'ai.outputLimit': t.aiOutputLimit, 'ai.selectionMissing': t.aiSelectionMissing, 'ai.noBriefAnswer': t.aiNoBriefAnswer, 'ai.transcriptTooLarge': t.aiTranscriptTooLarge, 'ai.configuration': t.aiConfiguration, 'ai.unavailable': t.aiUnavailable }[code]
}

export function ModeButton({ active, onClick, Icon, children }: { active: boolean; onClick: () => void; Icon: LucideIcon; children: string }): ReactElement { return <button type="button" onClick={onClick} aria-pressed={active} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] leading-3 font-semibold tracking-[-0.01em] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus ${active ? 'bg-ui-control-active text-ui-text' : 'bg-ui-control text-ui-text-secondary hover:bg-ui-control-hover'}`}><Icon className={`size-3.5 ${active ? 'fill-current' : ''}`} aria-hidden="true" />{children}</button> }
function IconButton({ label, onClick, Icon, iconClassName = '', hasNotification = false }: { label: string; onClick: () => void; Icon: LucideIcon; iconClassName?: string; hasNotification?: boolean }): ReactElement { return <Tooltip content={label}><button type="button" aria-label={label} onClick={onClick} className="group relative grid size-8 place-items-center rounded-lg flat-button transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"><Icon className={`size-4 ${iconClassName}`} aria-hidden="true" />{hasNotification ? <span aria-hidden="true" className="absolute -top-1 -right-1 size-2 rounded-full bg-ui-notification ring-1 ring-ui-chrome" /> : null}</button></Tooltip> }
