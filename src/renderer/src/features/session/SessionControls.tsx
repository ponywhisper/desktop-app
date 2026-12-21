import { Check, LoaderCircle, Pause, Play, Square, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import { Tooltip } from '../../components/ui/tooltip'
import type { Copy } from '../../lib/i18n'
import type { SessionState } from '../audio/useAudioCapture'
import type { ModelReadiness } from './useModelReadiness'

export function SessionControls({ copy, state, readiness, onPlay, onPause, onRequestStop, onOpenModels }: { copy: Copy; state: SessionState; readiness: ModelReadiness; onPlay: () => void; onPause: () => void; onRequestStop: () => void; onOpenModels: () => void }): ReactElement {
  const activeStatus = { starting: copy.sessionStarting, active: copy.sessionActive, stopping: copy.sessionStopping, paused: copy.sessionPaused } as const
  const status = state === 'idle' || state === 'paused' ? <ReadinessStatus copy={copy} readiness={readiness} onOpenModels={onOpenModels} /> : <span className={state === 'active' ? 'text-ui-success' : 'text-ui-text-muted'}>{activeStatus[state]}</span>
  const canStart = readiness === 'ready'
  return <div className="flex justify-self-start items-center gap-1"><SessionButton label={copy.startSession} disabled={!canStart || state === 'active' || state === 'starting' || state === 'stopping'} onClick={onPlay} Icon={Play} /><SessionButton label={copy.pauseSession} disabled={state !== 'active'} onClick={onPause} Icon={Pause} /><SessionButton label={copy.endSession} disabled={state === 'idle' || state === 'starting' || state === 'stopping'} onClick={onRequestStop} Icon={Square} danger /><span className="ml-2 text-xs text-ui-text-muted" aria-live="polite">{status}</span></div>
}

function ReadinessStatus({ copy, readiness, onOpenModels }: { copy: Copy; readiness: ModelReadiness; onOpenModels: () => void }): ReactElement {
  if (readiness === 'checking') return <span className="inline-flex items-center gap-1.5"><LoaderCircle className="size-3.5 animate-spin text-ui-text-muted" aria-hidden="true" />{copy.sessionCheckingModels}</span>
  if (readiness === 'ready') return <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-ui-success" aria-hidden="true" />{copy.sessionIdle}</span>
  const label = readiness === 'missing-stt' ? copy.sessionSttModelLink : readiness === 'missing-qa' ? copy.sessionQaModelLink : copy.sessionModelsLink
  return <span className="inline-flex items-center gap-1.5"><TriangleAlert className="size-3.5 shrink-0 text-ui-warning" aria-hidden="true" />{copy.sessionNeedsModels} <button type="button" onClick={onOpenModels} className="text-ui-text-secondary transition hover:text-ui-text">{label}</button></span>
}

function SessionButton({ label, disabled, onClick, Icon, danger = false }: { label: string; disabled: boolean; onClick: () => void; Icon: LucideIcon; danger?: boolean }): ReactElement { return <Tooltip content={label}><button type="button" disabled={disabled} onClick={onClick} aria-label={label} className={`flat-button grid size-8 place-items-center rounded-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus disabled:cursor-not-allowed disabled:opacity-35 ${danger ? 'text-ui-danger hover:text-ui-danger-hover' : ''}`}><Icon className={`size-3.5 ${disabled ? '' : 'fill-current'}`} aria-hidden="true" /></button></Tooltip> }
