import { LoaderCircle } from 'lucide-react'
import type { ReactElement } from 'react'
import type { SavedSession } from '../../../../shared/contracts'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import type { Copy } from '../../lib/i18n'
import type { StopAction } from './useSessionController'

type Props = { confirmStop: boolean; stopCanPause: boolean; stopAction: StopAction; pendingSession: SavedSession | null; switchingSession: boolean; setConfirmStop(open: boolean): void; setPendingSession(session: SavedSession | null): void; onConfirmStop(): Promise<void>; onPauseStop(): Promise<void>; onConfirmSwitch(): Promise<void>; copy: Copy }

export function SessionConfirmationDialogs({ confirmStop, stopCanPause, stopAction, pendingSession, switchingSession, setConfirmStop, setPendingSession, onConfirmStop, onPauseStop, onConfirmSwitch, copy }: Props): ReactElement {
  const stopPending = stopAction !== null
  const finishLabel = stopCanPause ? copy.endAndStartNewSession : copy.confirm
  return <>
    <Dialog open={confirmStop} onOpenChange={setConfirmStop} disablePointerDismissal={stopPending}>
      <DialogContent closeLabel={copy.closeDialog} hideClose={stopPending} aria-busy={stopPending}>
        <DialogHeader>
          <DialogTitle>{stopCanPause ? copy.confirmStopSessionTitle : copy.confirmEndSession}</DialogTitle>
          <DialogDescription>{stopCanPause ? copy.confirmStopSessionDescription : copy.confirmEndSessionDescription}</DialogDescription>
        </DialogHeader>
        <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={stopPending} onClick={() => setConfirmStop(false)} className="flat-button rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45">{copy.cancel}</button>{stopCanPause ? <button type="button" disabled={stopPending} onClick={() => void onPauseStop()} className="flat-button inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45" aria-live="polite">{stopAction === 'pause' ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : null}{stopAction === 'pause' ? copy.sessionPausing : copy.pauseSessionChoice}</button> : null}<button type="button" disabled={stopPending} onClick={() => void onConfirmStop()} className="ui-button-danger inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed" aria-live="polite">{stopAction === 'finish' ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : null}{stopAction === 'finish' ? copy.sessionStopping : finishLabel}</button></div>
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(pendingSession)} onOpenChange={(open) => !open && !switchingSession && setPendingSession(null)} disablePointerDismissal={switchingSession}>
      <DialogContent closeLabel={copy.closeDialog} layer="nested" hideClose={switchingSession} aria-busy={switchingSession}>
        <DialogHeader>
          <DialogTitle>{copy.confirmSwitchSession}</DialogTitle>
          <DialogDescription>{copy.confirmSwitchSessionDescription}</DialogDescription>
        </DialogHeader>
        <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={switchingSession} onClick={() => setPendingSession(null)} className="flat-button rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45">{copy.no}</button><button type="button" disabled={switchingSession} onClick={() => void onConfirmSwitch()} className="ui-button-danger inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed" aria-live="polite">{switchingSession ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : null}{switchingSession ? copy.sessionSwitching : copy.endAndSwitchSession}</button></div>
      </DialogContent>
    </Dialog>
  </>
}
