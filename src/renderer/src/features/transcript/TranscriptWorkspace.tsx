import { ArrowDown, Mic, MicOff, User, Users, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { type ReactElement, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AudioMeter, AudioSource, TranscriptUpdate } from '../../../../shared/contracts'
import type { Copy } from '../../lib/i18n'
import { Tooltip } from '../../components/ui/tooltip'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../../components/ui/resizable'
import { AudioLevelMeter } from '../audio/AudioLevelMeter'
import type { TranscriptSegment } from '../audio/useAudioCapture'

type Props = {
  channelEnabled: Record<AudioSource, boolean>
  mode: 'combined' | 'separate'
  meters: AudioMeter[]
  transcripts: Record<AudioSource, TranscriptUpdate>
  timeline: TranscriptSegment[]
  interimSequences: Record<AudioSource, number | null>
  onToggleChannel: (source: AudioSource) => Promise<void>
  selectedWord: TranscriptWordSelection | null
  onWordSelect?: (selection: TranscriptWordSelection | null) => void
  emptyLabel: string
  copy: Copy
}

/** A safe renderer-side anchor for the future explain-selection IPC request. */
export type TranscriptWordSelection = {
  source: AudioSource
  word: string
  wordIndex: number
  startOffset: number
  endOffset: number
  transcriptText: string
}

export function TranscriptWorkspace({ channelEnabled, mode, meters, transcripts, timeline, interimSequences, onToggleChannel, selectedWord, onWordSelect, emptyLabel, copy }: Props): ReactElement {
  const microphone = meters.find((meter) => meter.source === 'microphone')!
  const system = meters.find((meter) => meter.source === 'system')!
  const [wordHoverActive, setWordHoverActive] = useState(false)
  if (mode === 'combined') return <CombinedCard channelEnabled={channelEnabled} microphone={microphone} system={system} transcripts={transcripts} timeline={timeline} interimSequences={interimSequences} onToggleChannel={onToggleChannel} selectedWord={selectedWord} onWordSelect={onWordSelect} onWordHoverChange={setWordHoverActive} pauseAutoScroll={wordHoverActive} emptyLabel={emptyLabel} copy={copy} />
  return <section className="h-full min-h-0" aria-label={copy.separateTranscripts}><ResizablePanelGroup orientation="horizontal" className="h-full">
    <ResizablePanel defaultSize="50%" minSize="25%"><TranscriptCard title={copy.you} source="microphone" meter={microphone} transcript={transcripts.microphone} enabled={channelEnabled.microphone} LabelIcon={User} ActiveIcon={Mic} InactiveIcon={MicOff} onToggleChannel={onToggleChannel} selectedWord={selectedWord} onWordSelect={onWordSelect} onWordHoverChange={setWordHoverActive} pauseAutoScroll={wordHoverActive} emptyLabel={emptyLabel} copy={copy} /></ResizablePanel>
    <ResizableHandle orientation="horizontal" />
    <ResizablePanel defaultSize="50%" minSize="25%"><TranscriptCard title={copy.participant} source="system" meter={system} transcript={transcripts.system} enabled={channelEnabled.system} LabelIcon={Users} ActiveIcon={Volume2} InactiveIcon={VolumeX} onToggleChannel={onToggleChannel} selectedWord={selectedWord} onWordSelect={onWordSelect} onWordHoverChange={setWordHoverActive} pauseAutoScroll={wordHoverActive} emptyLabel={emptyLabel} copy={copy} /></ResizablePanel>
  </ResizablePanelGroup></section>
}

type CardProps = { title: string; source: AudioSource; meter: AudioMeter; transcript: TranscriptUpdate; enabled: boolean; LabelIcon: LucideIcon; ActiveIcon: LucideIcon; InactiveIcon: LucideIcon; onToggleChannel: Props['onToggleChannel']; selectedWord: Props['selectedWord']; onWordSelect: Props['onWordSelect']; onWordHoverChange: (active: boolean) => void; pauseAutoScroll: boolean; emptyLabel: string; copy: Copy }

function TranscriptCard({ title, source, meter, transcript, enabled, LabelIcon, ActiveIcon, InactiveIcon, onToggleChannel, selectedWord, onWordSelect, onWordHoverChange, pauseAutoScroll, emptyLabel, copy }: CardProps): ReactElement {
  return <article className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl text-ui-text backdrop-blur-2xl backdrop-saturate-150" style={{ background: 'var(--liquid-card-background)' }}>
    <header className="card-header-surface relative z-20 flex shrink-0 items-center justify-between border-b border-ui-border px-4 py-2 shadow-[0_12px_24px_-6px_rgb(0_0_0/25%)]">
      <h2 className="flex items-center gap-1.5 text-sm font-medium"><LabelIcon className="size-3.5 text-ui-text-secondary" aria-hidden="true" />{title}</h2>
      <div className="flex items-center gap-2"><AudioLevelMeter active={meter.state === 'capturing'} level={meter.level} /><MuteButton enabled={enabled} source={source} ActiveIcon={ActiveIcon} InactiveIcon={InactiveIcon} onClick={() => void onToggleChannel(source)} copy={copy} /></div>
    </header>
    <TranscriptScroller contentKey={`${transcript.finalText}\n${transcript.interimText}`} scrollLabel={copy.scrollToLatest} pauseAutoScroll={pauseAutoScroll}><TranscriptText transcript={transcript} empty={emptyLabel} selectedWord={selectedWord} onWordSelect={onWordSelect} onWordHoverChange={onWordHoverChange} /></TranscriptScroller>
  </article>
}

function CombinedCard({ channelEnabled, microphone, system, transcripts, timeline, interimSequences, onToggleChannel, selectedWord, onWordSelect, onWordHoverChange, pauseAutoScroll, emptyLabel, copy }: Omit<Props, 'mode' | 'meters'> & { microphone: AudioMeter; system: AudioMeter; onWordHoverChange: (active: boolean) => void; pauseAutoScroll: boolean }): ReactElement {
  const combinedTimeline = useMemo(() => mergeContinuousSegments(timeline), [timeline])
  return <section className="h-full min-h-0" aria-label={copy.combinedTranscripts}><article className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl text-ui-text backdrop-blur-2xl backdrop-saturate-150" style={{ background: 'var(--liquid-card-background)' }}>
    <header className="card-header-surface relative z-20 flex shrink-0 items-center justify-between border-b border-ui-border px-4 py-2 shadow-[0_12px_24px_-6px_rgb(0_0_0/25%)]"><h2 className="flex items-center gap-1.5 text-sm font-medium"><Users className="size-3.5 text-ui-text-secondary" aria-hidden="true" />{copy.combinedTranscript}</h2><div className="flex h-8 items-center"><ChannelControl meter={microphone} enabled={channelEnabled.microphone} title={copy.you} source="microphone" ActiveIcon={Mic} InactiveIcon={MicOff} onToggleChannel={onToggleChannel} copy={copy} className="pr-4" /><span aria-hidden="true" className="h-full w-px bg-ui-border" /><ChannelControl meter={system} enabled={channelEnabled.system} title={copy.participant} source="system" ActiveIcon={Volume2} InactiveIcon={VolumeX} onToggleChannel={onToggleChannel} copy={copy} className="flex-row-reverse pl-4" meterAlign="start" /></div></header>
    <TranscriptScroller contentKey={`${combinedTimeline.map((segment) => segment.text).join('\n')}\n${transcripts.microphone.interimText}:${interimSequences.microphone}\n${transcripts.system.interimText}:${interimSequences.system}`} scrollLabel={copy.scrollToLatest} pauseAutoScroll={pauseAutoScroll}><CombinedTranscriptText timeline={combinedTimeline} transcripts={transcripts} interimSequences={interimSequences} selectedWord={selectedWord} onWordSelect={onWordSelect} onWordHoverChange={onWordHoverChange} empty={emptyLabel} /></TranscriptScroller>
  </article></section>
}

/** Soniox may deliver one word in several subword events; render uninterrupted events as one text run. */
function mergeContinuousSegments(segments: TranscriptSegment[]): TranscriptSegment[] {
  return segments.reduce<TranscriptSegment[]>((merged, segment) => {
    const previous = merged.at(-1)
    if (previous && previous.source === segment.source && !segment.separateFromPrevious) {
      previous.text += segment.text
      return merged
    }
    merged.push({ ...segment })
    return merged
  }, [])
}

export type CombinedEntry = { source: AudioSource; text: string; characterOffset: number; separateFromPrevious: boolean; sequence: number }

/** Builds selectable words from the complete visible timeline, not individual STT messages. */
function CombinedTranscriptText({ timeline, transcripts, interimSequences, selectedWord, onWordSelect, onWordHoverChange, empty }: { timeline: TranscriptSegment[]; transcripts: Record<AudioSource, TranscriptUpdate>; interimSequences: Record<AudioSource, number | null>; selectedWord: Props['selectedWord']; onWordSelect: Props['onWordSelect']; onWordHoverChange: (active: boolean) => void; empty: string }): ReactElement {
  const [hoveredStart, setHoveredStart] = useState<number | null>(null)
  const entries = combinedEntries(timeline, transcripts, interimSequences)
  if (entries.length === 0) return <p className="text-sm leading-5 text-ui-text-muted italic">{empty}</p>

  let text = ''
  const characterMap: Array<{ source: AudioSource; sourceOffset: number } | null> = []
  for (const entry of entries) {
    if (entry.separateFromPrevious && text) { text += ' '; characterMap.push(null) }
    text += entry.text
    for (let index = 0; index < entry.text.length; index += 1) characterMap.push({ source: entry.source, sourceOffset: entry.characterOffset + index })
  }

  const wordIndexes: Record<AudioSource, number> = { microphone: 0, system: 0 }
  const children: ReactNode[] = []
  let cursor = 0
  for (const match of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const start = match.index ?? 0
    const word = match[0]
    if (start > cursor) children.push(<span key={`text-${cursor}`}>{text.slice(cursor, start)}</span>)
    const first = characterMap[start]
    const last = characterMap[start + word.length - 1]
    if (!first || !last || first.source !== last.source) children.push(<span key={`word-${start}`}>{word}</span>)
    else {
      const source = first.source
      const wordIndex = wordIndexes[source]++
      const startOffset = first.sourceOffset
      const endOffset = last.sourceOffset + 1
      const transcriptText = joinTranscriptParts(transcripts[source].finalText, transcripts[source].interimText)
      const pinned = selectedWord?.source === source && selectedWord.startOffset === startOffset && selectedWord.endOffset === endOffset && selectedWord.word === word
      const highlighted = pinned || hoveredStart === start
      const select = (): void => onWordSelect?.(pinned ? null : { source, word, wordIndex, startOffset, endOffset, transcriptText })
      children.push(<span key={`word-${source}-${startOffset}-${endOffset}`} role="button" tabIndex={0} aria-pressed={pinned} onMouseEnter={() => { setHoveredStart(start); onWordHoverChange(true) }} onMouseLeave={() => { setHoveredStart(null); onWordHoverChange(false) }} onClick={select} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select() } }} className={`inline-block cursor-pointer rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ui-focus ${highlighted ? 'bg-ui-control-active text-ui-text shadow-[0_0_0_3px_rgb(128_128_128/18%)]' : ''}`}>{word}</span>)
    }
    cursor = start + word.length
  }
  if (cursor < text.length) children.push(<span key={`text-${cursor}`}>{text.slice(cursor)}</span>)
  return <p className="text-sm leading-5 text-ui-text-secondary">{children}</p>
}

export function combinedEntries(timeline: TranscriptSegment[], transcripts: Record<AudioSource, TranscriptUpdate>, interimSequences: Record<AudioSource, number | null>): CombinedEntry[] {
  const entries = timeline.map(({ source, text, characterOffset, separateFromPrevious, sequence }) => ({ source, text, characterOffset, separateFromPrevious, sequence }))
  for (const source of ['microphone', 'system'] as const) {
    const text = transcripts[source].interimText
    const sequence = interimSequences[source]
    if (text && sequence !== null) entries.push({ source, text, characterOffset: transcripts[source].finalText.length, separateFromPrevious: false, sequence })
  }
  const ordered = entries.sort((left, right) => left.sequence - right.sequence)
  return ordered.map((entry, index) => ({ ...entry, separateFromPrevious: entry.separateFromPrevious || (index > 0 && ordered[index - 1].source !== entry.source) }))
}

function ChannelControl({ meter, enabled, title, source, ActiveIcon, InactiveIcon, onToggleChannel, copy, className, meterAlign = 'end' }: { meter: AudioMeter; enabled: boolean; title: string; source: AudioSource; ActiveIcon: LucideIcon; InactiveIcon: LucideIcon; onToggleChannel: Props['onToggleChannel']; copy: Copy; className: string; meterAlign?: 'start' | 'end' }): ReactElement { return <section className={`flex min-w-0 items-center gap-2 ${className}`}><AudioLevelMeter active={meter.state === 'capturing'} level={meter.level} align={meterAlign} /><MuteButton enabled={enabled} source={source} ActiveIcon={ActiveIcon} InactiveIcon={InactiveIcon} onClick={() => void onToggleChannel(source)} copy={copy} /></section> }
function MuteButton({ enabled, source, ActiveIcon, InactiveIcon, onClick, copy }: { enabled: boolean; source: AudioSource; ActiveIcon: LucideIcon; InactiveIcon: LucideIcon; onClick: () => void; copy: Copy }): ReactElement { const label = source === 'microphone' ? (enabled ? copy.muteMicrophone : copy.unmuteMicrophone) : (enabled ? copy.muteSystemAudio : copy.unmuteSystemAudio); const Icon = enabled ? ActiveIcon : InactiveIcon; return <Tooltip content={label}><button type="button" onClick={onClick} aria-pressed={enabled} aria-label={label} className="group flat-button grid size-8 place-items-center rounded-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"><Icon className={`size-4 ${enabled ? '' : 'fill-current text-ui-danger group-hover:text-ui-danger-hover'}`} aria-hidden="true" /></button></Tooltip> }
function TranscriptScroller({ children, contentKey, scrollLabel, pauseAutoScroll }: { children: ReactNode; contentKey: string; scrollLabel: string; pauseAutoScroll: boolean }): ReactElement {
  const elementRef = useRef<HTMLDivElement>(null)
  const followLatest = useRef(true)
  const resumeAfterHover = useRef(false)
  const [atLatest, setAtLatest] = useState(true)
  const measureDistance = (): number => { const element = elementRef.current; return element ? element.scrollHeight - element.scrollTop - element.clientHeight : 0 }

  useLayoutEffect(() => {
    const element = elementRef.current
    if (!element) return
    if (pauseAutoScroll) {
      resumeAfterHover.current ||= followLatest.current
      return
    }
    if (resumeAfterHover.current || followLatest.current) element.scrollTop = element.scrollHeight
    resumeAfterHover.current = false
  }, [contentKey, pauseAutoScroll])

  const handleScroll = (): void => {
    const nextAtLatest = measureDistance() < 32
    // A deliberate scroll while inspecting a word takes precedence over the
    // hover-resume behaviour; never pull the reader back to the latest line.
    if (pauseAutoScroll && !nextAtLatest) resumeAfterHover.current = false
    followLatest.current = nextAtLatest
    setAtLatest(nextAtLatest)
  }
  const scrollToLatest = (): void => {
    const element = elementRef.current
    if (!element) return
    followLatest.current = true
    setAtLatest(true)
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' })
  }

  return <div className="relative z-10 min-h-0 flex-1"><div ref={elementRef} onScroll={handleScroll} className="glass-scrollbar card-content h-full overflow-y-auto px-5 py-4">{children}</div>{!atLatest ? <button type="button" onClick={scrollToLatest} aria-label={scrollLabel} title={scrollLabel} className="ui-icon-button absolute bottom-3 left-1/2 grid size-9 -translate-x-1/2 place-items-center rounded-full shadow-xl shadow-ui-scrim/20 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"><ArrowDown className="size-4" aria-hidden="true" /></button> : null}</div>
}
function TranscriptText({ transcript, empty, selectedWord, onWordSelect, onWordHoverChange, inline = false, wordOffset = 0, characterOffset = 0, contextTranscriptText }: { transcript: TranscriptUpdate; empty: string; selectedWord: Props['selectedWord']; onWordSelect?: Props['onWordSelect']; onWordHoverChange: (active: boolean) => void; inline?: boolean; wordOffset?: number; characterOffset?: number; contextTranscriptText?: string }): ReactElement {
  const [hoveredWord, setHoveredWord] = useState<number | null>(null)
  if (!transcript.finalText && !transcript.interimText) return inline ? <></> : <p className="text-sm leading-5 text-ui-text-muted italic">{empty}</p>
  const finalParts = transcript.finalText.split(/(\s+|[^\p{L}\p{N}]+)/u)
  const interimParts = transcript.interimText.split(/(\s+|[^\p{L}\p{N}]+)/u)
  const finalWordCount = countWords(finalParts)
  const transcriptText = contextTranscriptText ?? joinTranscriptParts(transcript.finalText, transcript.interimText)
  const renderParts = (parts: string[], wordOffset: number, partCharacterOffset: number, kind: 'final' | 'interim'): ReactElement[] => {
    let localWordIndex = 0
    let localCharacterOffset = partCharacterOffset
    return parts.map((part, index) => {
      const startOffset = localCharacterOffset
      localCharacterOffset += part.length
      if (!/^[\p{L}\p{N}]+$/u.test(part)) return <span key={`${kind}-${startOffset}-${index}`}>{part}</span>
      const wordIndex = wordOffset + wordOffsetWithinText + localWordIndex++
      const endOffset = localCharacterOffset
      const pinned = selectedWord?.source === transcript.source && selectedWord.startOffset === startOffset && selectedWord.endOffset === endOffset && selectedWord.word === part
      const highlighted = pinned || hoveredWord === startOffset
      const select = (): void => onWordSelect?.(pinned ? null : { source: transcript.source, word: part, wordIndex, startOffset, endOffset, transcriptText })
      return <span key={`${kind}-${startOffset}-${endOffset}`} role="button" tabIndex={0} aria-pressed={pinned} onMouseEnter={() => { setHoveredWord(startOffset); onWordHoverChange(true) }} onMouseLeave={() => { setHoveredWord(null); onWordHoverChange(false) }} onClick={select} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select() } }} className={`inline-block cursor-pointer rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ui-focus ${highlighted ? 'bg-ui-control-active text-ui-text shadow-[0_0_0_3px_rgb(128_128_128/18%)]' : ''}`}>{part}</span>
    })
  }

  const wordOffsetWithinText = wordOffset
  const content = <>{renderParts(finalParts, 0, characterOffset, 'final')}{renderParts(interimParts, finalWordCount, characterOffset + transcript.finalText.length, 'interim')}</>
  return inline ? <span>{content}</span> : <p className="text-sm leading-5 text-ui-text-secondary">{content}</p>
}

function countWords(value: string | string[]): number {
  const text = Array.isArray(value) ? value.join('') : value
  return text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0
}

function joinTranscriptParts(finalText: string, interimText: string): string { return `${finalText}${interimText}` }
