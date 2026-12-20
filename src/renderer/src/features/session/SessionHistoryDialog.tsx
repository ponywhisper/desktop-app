import { Download, ListVideo, LogIn, Trash2 } from 'lucide-react'
import { type ReactElement, useState } from 'react'
import type { SavedSession } from '../../../../shared/contracts'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { toast } from '../../components/ui/toast'
import { Tooltip } from '../../components/ui/tooltip'
import type { Copy } from '../../lib/i18n'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessions: SavedSession[]
  loading: boolean
  allowActiveResume: boolean
  onResume: (session: SavedSession) => Promise<void>
  onDelete: (session: SavedSession) => Promise<void>
  onClear: () => Promise<void>
  onExportSession: (session: SavedSession) => Promise<void>
  onExportAll: () => Promise<void>
  copy: Copy
}

/** Displays locally saved sessions and keeps deletion behind an explicit confirmation. */
export function SessionHistoryDialog({ open, onOpenChange, sessions, loading, allowActiveResume, onResume, onDelete, onClear, onExportSession, onExportAll, copy }: Props): ReactElement {
  const [sessionToDelete, setSessionToDelete] = useState<SavedSession | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [exporting, setExporting] = useState<string | null>(null)
  const hasClearableSessions = sessions.some((item) => item.status !== 'active')
  const deleteSession = async (): Promise<void> => {
    if (!sessionToDelete || deleting) return
    setDeleting(true)
    try { await onDelete(sessionToDelete); setSessionToDelete(null) } catch { toast.error(copy.historyDeleteError) } finally { setDeleting(false) }
  }
  const clearHistory = async (): Promise<void> => {
    if (clearing) return
    setClearing(true)
    try { await onClear(); setConfirmClearOpen(false) } catch { toast.error(copy.historyClearError) } finally { setClearing(false) }
  }
  const exportSession = async (session: SavedSession): Promise<void> => {
    if (exporting) return
    setExporting(session.id)
    try { await onExportSession(session) } catch { toast.error(copy.historyExportError) } finally { setExporting(null) }
  }
  const exportAll = async (): Promise<void> => {
    if (exporting) return
    setExporting('all')
    try { await onExportAll() } catch { toast.error(copy.historyExportError) } finally { setExporting(null) }
  }
  return <>
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent closeLabel={copy.closeDialog} closeClassName="!top-2 !right-3 !border-0" className="h-147 max-h-[90dvh] overflow-hidden" style={{ width: 'calc(65vw - 2rem)', maxWidth: '80rem', padding: 0 }}>
        <section className="flex h-full min-h-0 flex-col">
          <div className="dialog-chrome-surface flex h-12 shrink-0 items-center border-b border-ui-border px-5 pr-14"><DialogHeader><DialogTitle className="flex items-center gap-2 text-base"><ListVideo className="size-4 text-ui-text-muted" aria-hidden="true" />{copy.history}</DialogTitle></DialogHeader></div>
          <div className="settings-scrollbar min-h-0 flex-1 overflow-y-auto">
            {loading ? <p className="py-8 text-center text-sm italic text-ui-text-muted">{copy.historyLoading}</p> : sessions.length === 0 ? <p className="py-8 text-center text-sm italic text-ui-text-muted">{copy.historyEmpty}</p> : <div className="divide-y divide-ui-border">
              {sessions.map((item) => <article key={item.id} className="grid min-h-14 grid-cols-[9rem_minmax(0,1fr)_auto] items-center gap-4 px-5 py-2.5 transition-colors hover:bg-ui-list-row-hover">
                <time className="text-xs text-ui-text-muted" dateTime={item.startedAt}>{new Date(item.startedAt).toLocaleString()}</time>
                <p className="truncate text-sm text-ui-text-secondary" title={item.preview ?? item.title}>{item.preview ?? item.title}</p>
                <div className="flex items-center gap-1.5">
                  <Tooltip content={copy.historyOpenSession}><button type="button" aria-label={`${copy.historyOpenSession}: ${item.title}`} onClick={() => void onResume(item)} className="ui-list-action grid size-7 place-items-center rounded-md" disabled={item.status === 'active' && !allowActiveResume}><LogIn className="size-3.5" aria-hidden="true" /></button></Tooltip>
                  <Tooltip content={copy.historyDownloadTranscript}><button type="button" aria-label={`${copy.historyDownloadTranscript}: ${item.title}`} onClick={() => void exportSession(item)} className="ui-list-action grid size-7 place-items-center rounded-md" disabled={item.status === 'active' || exporting !== null}><Download className="size-3.5" aria-hidden="true" /></button></Tooltip>
                  <Tooltip content={copy.historyDeleteSession}><button type="button" aria-label={`${copy.historyDeleteSession}: ${item.title}`} onClick={() => setSessionToDelete(item)} className="ui-list-action ui-list-action-danger grid size-7 place-items-center rounded-md" disabled={item.status === 'active'}><Trash2 className="size-3.5" aria-hidden="true" /></button></Tooltip>
                </div>
              </article>)}
            </div>}
          </div>
          <footer className="dialog-chrome-surface flex h-14 shrink-0 items-center justify-end gap-2 border-t border-ui-border px-5"><button type="button" className="flat-button inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs" disabled={sessions.length === 0 || exporting !== null} onClick={() => void exportAll()}><Download className="size-3.5" aria-hidden="true" />{copy.historyExportSessions}</button><button type="button" className="ui-button-danger-outline h-8 rounded-md px-3 text-xs font-medium disabled:cursor-not-allowed" disabled={!hasClearableSessions || clearing} onClick={() => setConfirmClearOpen(true)}>{copy.historyClear}</button></footer>
        </section>
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(sessionToDelete)} onOpenChange={(nextOpen) => { if (!nextOpen && !deleting) setSessionToDelete(null) }} disablePointerDismissal>
      <DialogContent hideClose closeLabel={copy.closeDialog} className="max-w-sm space-y-4">
        <DialogHeader><DialogTitle>{copy.historyDeleteTitle}</DialogTitle><DialogDescription>{copy.historyDeleteDescription}</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2"><button type="button" className="flat-button h-8 rounded-md px-3 text-xs" disabled={deleting} onClick={() => setSessionToDelete(null)}>{copy.cancel}</button><button type="button" className="ui-button-danger h-8 rounded-md px-3 text-xs font-medium" disabled={deleting} onClick={() => void deleteSession()}>{deleting ? copy.historyDeleting : copy.deleteSession}</button></div>
      </DialogContent>
    </Dialog>
    <Dialog open={confirmClearOpen} onOpenChange={(nextOpen) => { if (!nextOpen && !clearing) setConfirmClearOpen(false) }} disablePointerDismissal>
      <DialogContent hideClose closeLabel={copy.closeDialog} className="max-w-sm space-y-4">
        <DialogHeader><DialogTitle>{copy.historyClearTitle}</DialogTitle><DialogDescription>{copy.historyClearDescription}</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2"><button type="button" className="flat-button h-8 rounded-md px-3 text-xs" disabled={clearing} onClick={() => setConfirmClearOpen(false)}>{copy.cancel}</button><button type="button" className="ui-button-danger h-8 rounded-md px-3 text-xs font-medium" disabled={clearing} onClick={() => void clearHistory()}>{clearing ? copy.historyClearing : copy.historyClear}</button></div>
      </DialogContent>
    </Dialog>
  </>
}
