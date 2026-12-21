import { Lightbulb, FileText, MessagesSquare, MessageSquare, Moon, Sun } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import type { AudioMeter, AudioSource, TranscriptUpdate } from '../../../shared/contracts'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../components/ui/resizable'
import type { SessionState, TranscriptSegment } from '../features/audio/useAudioCapture'
import { ExplanationPanel } from '../features/explanation/ExplanationPanel'
import { SessionControls } from '../features/session/SessionControls'
import { TranscriptWorkspace, type TranscriptWordSelection } from '../features/transcript/TranscriptWorkspace'
import { copy, demoInterview } from '../lib/i18n'
import { ModeButton } from './App'

/** Static browser-only interview preview; it never starts capture or provider calls. */
export function DemoApp(): ReactElement {
  const t = copy.Russian
  const [mode, setMode] = useState<'combined' | 'separate'>('separate')
  const [sessionState, setSessionState] = useState<SessionState>('active')
  const [channelEnabled, setChannelEnabled] = useState<Record<AudioSource, boolean>>({ microphone: true, system: true })
  const [selectedWord, setSelectedWord] = useState<TranscriptWordSelection | null>(null)
  const [isDark, setIsDark] = useState(() => {
    const preference = localStorage.getItem('ponywhisper.theme')
    return preference === 'dark' || (preference !== 'light' && (window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true))
  })
  const { transcripts, timeline } = useMemo(buildDemoTranscript, [])
  const [brief, setBrief] = useState<string>(demoInterview.brief)
  const [detailed, setDetailed] = useState<string>(demoInterview.detailed)
  const meters: AudioMeter[] = [
    { source: 'microphone', state: sessionState === 'active' && channelEnabled.microphone ? 'capturing' : 'idle', level: 0.17 },
    { source: 'system', state: sessionState === 'active' && channelEnabled.system ? 'capturing' : 'idle', level: 0.12 }
  ]

  useEffect(() => { document.documentElement.lang = 'ru' }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', isDark) }, [isDark])

  const selectWord = (selection: TranscriptWordSelection | null): void => {
    setSelectedWord(selection)
    const isDocker = selection?.word.toLocaleLowerCase('ru') === 'docker'
    setBrief(isDocker ? demoInterview.brief : '')
    setDetailed(isDocker ? demoInterview.detailed : '')
  }

  return <main className="relative flex h-dvh flex-col overflow-hidden bg-ui-window transition-colors duration-500">
    <header className="card-header-surface z-30 flex h-14 shrink-0 items-center border-b border-ui-border px-5 py-2 sm:px-8"><div className="mx-auto grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center">
      <SessionControls copy={t} state={sessionState} readiness="ready" onPlay={() => setSessionState('active')} onPause={() => setSessionState('paused')} onRequestStop={() => setSessionState('idle')} onOpenModels={() => {}} />
      <div className="flex items-center overflow-hidden rounded-lg border border-ui-border bg-ui-control divide-x divide-ui-border"><ModeButton active={mode === 'combined'} onClick={() => setMode('combined')} Icon={MessageSquare}>{t.singleWindow}</ModeButton><ModeButton active={mode === 'separate'} onClick={() => setMode('separate')} Icon={MessagesSquare}>{t.twoWindows}</ModeButton></div>
      <div className="flex justify-self-end"><button type="button" aria-label={isDark ? t.lightTheme : t.darkTheme} title={isDark ? t.lightTheme : t.darkTheme} onClick={() => setIsDark((current) => !current)} className="flat-button grid size-8 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus">{isDark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}</button></div>
    </div></header>
    <div className="relative z-10 flex min-h-0 flex-1 flex-col px-5 py-3 sm:px-8"><ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1" aria-label={t.combinedTranscripts}>
      <ResizablePanel defaultSize="60%" minSize="25%" style={{ overflow: 'visible' }}><TranscriptWorkspace channelEnabled={channelEnabled} mode={mode} meters={meters} timeline={timeline} transcripts={transcripts} interimSequences={{ microphone: null, system: null }} onToggleChannel={async (source) => setChannelEnabled((current) => ({ ...current, [source]: !current[source] }))} selectedWord={selectedWord} onWordSelect={selectWord} emptyLabel={t.waitingForSpeech} copy={t} /></ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize="17%" minSize="8%" style={{ overflow: 'visible' }}><ExplanationPanel title={t.briefHint} actionLabel={t.details} Icon={Lightbulb} answer={brief} error={null} loading={false} emptyLabel={t.waitingSelection} onAction={() => setDetailed(demoInterview.detailed)} /></ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize="23%" minSize="12%" style={{ overflow: 'visible' }}><ExplanationPanel title={t.detailedHint} Icon={FileText} answer={detailed} error={null} loading={false} emptyLabel={t.pressDetails} /></ResizablePanel>
    </ResizablePanelGroup></div>
  </main>
}

function buildDemoTranscript(): { transcripts: Record<AudioSource, TranscriptUpdate>; timeline: TranscriptSegment[] } {
  const texts: Record<AudioSource, string> = { microphone: '', system: '' }
  const timeline: TranscriptSegment[] = []
  for (const [sequence, entry] of demoInterview.exchanges.entries()) {
    const source: AudioSource = entry.source
    const prefix = texts[source] ? ' ' : ''
    const text = `${prefix}${entry.text}`
    const characterOffset = texts[source].length
    const wordOffset = texts[source].match(/[\p{L}\p{N}]+/gu)?.length ?? 0
    texts[source] += text
    timeline.push({ source, text, characterOffset, wordOffset, sequence, separateFromPrevious: sequence > 0 })
  }
  return {
    transcripts: {
      microphone: { source: 'microphone', finalText: texts.microphone, interimText: '' },
      system: { source: 'system', finalText: texts.system, interimText: '' }
    },
    timeline
  }
}
