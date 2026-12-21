import { Bot, KeyRound, ListVideo, MessageSquare, RefreshCw, SlidersHorizontal, TextQuote } from 'lucide-react'
import { type ReactElement, useEffect, useState } from 'react'
import type { DialogRoot } from '@base-ui/react/dialog'
import type { ApiKeyProvider, AppSettings } from '../../../../shared/contracts'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { toast } from '../../components/ui/toast'
import type { Copy } from '../../lib/i18n'
import type { ThemeMode } from '../../lib/theme'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'
import { AnswersSettingsPanel } from './AnswersSettingsPanel'
import { ApiKeysSettingsPanel } from './ApiKeysSettingsPanel'
import { ContextSettingsPanel } from './ContextSettingsPanel'
import { GeneralSettingsPanel } from './GeneralSettingsPanel'
import { ModelsSettingsPanel } from './ModelsSettingsPanel'
import { SessionsSettingsPanel } from './SessionsSettingsPanel'
import { UpdatesSettingsPanel } from './UpdatesSettingsPanel'
import { SettingsActions } from './SettingsActions'
import { SettingsSidebar } from './SettingsSidebar'
import type { SettingsSection, SettingsSectionId } from './settings-types'
import { type UpdateStatus, visualMockUpdateStatus } from './update-status'
import { useSettingsDraft } from './useSettingsDraft'

type Props = { open: boolean; onOpenChange: (open: boolean) => void; copy: Copy; settings?: AppSettings; themeMode: ThemeMode; onThemeModeChange: (mode: ThemeMode) => void; initialSection?: SettingsSectionId; onSettingsSaved?: (settings: AppSettings) => void; onKeysChanged?: () => void; settingsLocked?: boolean; updateStatus?: UpdateStatus; updateInstallBlocked?: boolean }

/** Navigation shell for settings. Each panel owns its form and temporary draft state. */
export function SettingsDialog({ open, onOpenChange, copy, settings, themeMode, onThemeModeChange, initialSection = 'general', onSettingsSaved, onKeysChanged, settingsLocked = false, updateStatus = visualMockUpdateStatus, updateInstallBlocked = false }: Props): ReactElement {
  const client = usePonyWhisperClient()
  const [section, setSection] = useState<SettingsSectionId>('general')
  const [savedSettings, setSavedSettings] = useState<AppSettings | undefined>(settings)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const [keyToRemove, setKeyToRemove] = useState<ApiKeyProvider | null>(null)
  const [removingKey, setRemovingKey] = useState(false)
  const [keysRefreshToken, setKeysRefreshToken] = useState(0)
  const [confirmClearHistoryOpen, setConfirmClearHistoryOpen] = useState(false)
  const [clearingHistory, setClearingHistory] = useState(false)
  const [historyRevision, setHistoryRevision] = useState(0)
  const { draft, setDraft, reset, load, isDirty, canReset, markSaved } = useSettingsDraft(open, savedSettings)
  useEffect(() => { setSavedSettings(settings) }, [settings])
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setSection(initialSection)
    setConfirmCloseOpen(false)
    void client.app.bootstrap().then(({ settings: next }) => {
      if (cancelled) return
      setSavedSettings(next)
      load(next)
    })
    return () => { cancelled = true }
  }, [client, initialSection, open])
  const sections: SettingsSection[] = [
    { id: 'general', label: copy.settingsGeneral, description: copy.settingsGeneralDescription, Icon: SlidersHorizontal },
    { id: 'context', label: copy.settingsContext, description: copy.settingsContextDescription, Icon: MessageSquare },
    { id: 'answers', label: copy.settingsAnswers, description: copy.settingsAnswersDescription, Icon: TextQuote },
    { id: 'models', label: copy.settingsModels, description: copy.settingsModelsDescription, Icon: Bot },
    { id: 'keys', label: copy.settingsKeys, description: copy.settingsKeysDescription, Icon: KeyRound },
    { id: 'history', label: copy.settingsHistory, description: copy.settingsHistoryDescription, Icon: ListVideo },
    { id: 'updates', label: copy.settingsUpdates, description: copy.settingsUpdatesDescription, Icon: RefreshCw, hasNotification: ['available', 'downloading', 'downloaded'].includes(updateStatus.state) }
  ]
  const current = sections.find((item) => item.id === section)!
  const resetGeneral = (): void => { reset() }
  const save = async (): Promise<boolean> => {
    if (settingsLocked) return false
    try {
      const next = await client.app.saveSettings(draft)
      setSavedSettings(next)
      markSaved()
      onSettingsSaved?.(next)
      toast.success(copy.settingsSaved)
      return true
    } catch {
      toast.error(copy.settingsSaveError)
      return false
    }
  }
  const closeWithoutSaving = (): void => {
    setConfirmCloseOpen(false)
    onOpenChange(false)
  }
  const saveAndClose = async (): Promise<void> => {
    if (await save()) closeWithoutSaving()
  }
  const requestExit = (): void => {
    if (isDirty) { setConfirmCloseOpen(true); return }
    onOpenChange(false)
  }
  const requestClose = (nextOpen: boolean, details: DialogRoot.ChangeEventDetails): void => {
    if (nextOpen) return
    if (details.reason !== 'close-press') return
    requestExit()
  }
  const removeKey = async (): Promise<void> => {
    if (settingsLocked) return
    if (!keyToRemove || removingKey) return
    setRemovingKey(true)
    try { await client.keys.remove(keyToRemove.id); setKeyToRemove(null); setKeysRefreshToken((value) => value + 1); onKeysChanged?.(); toast.success(copy.apiKeyRemoved) } catch { toast.error(copy.apiKeyRemoveError) } finally { setRemovingKey(false) }
  }
  const clearHistory = async (): Promise<void> => {
    if (settingsLocked) return
    if (clearingHistory) return
    setClearingHistory(true)
    try { await client.sessions.clearHistory(); setConfirmClearHistoryOpen(false); setHistoryRevision((value) => value + 1); toast.success(copy.settingsHistoryCleared) } catch { toast.error(copy.settingsHistoryClearError) } finally { setClearingHistory(false) }
  }

  return <><Dialog open={open} onOpenChange={requestClose} disablePointerDismissal><DialogContent closeLabel={copy.closeDialog} closeClassName="!top-2 !right-3 !border-0" className="h-147 max-h-[90dvh] overflow-hidden" style={{ width: 'calc(65vw - 2rem)', maxWidth: '80rem', padding: 0 }}>
    <div className="flex h-full min-h-0">
      <SettingsSidebar copy={copy} section={section} sections={sections} onSectionChange={setSection} />
      <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="dialog-chrome-surface flex h-12 shrink-0 items-center border-b border-ui-border px-5 pr-14"><DialogHeader><DialogTitle className="text-base">{section === 'general' ? copy.settingsGeneralTitle : section === 'context' ? copy.settingsContextTitle : section === 'answers' ? copy.settingsAnswersTitle : current.label}</DialogTitle></DialogHeader></div>
        <div className="flex min-h-0 flex-1 flex-col p-5 pb-12">
          {section === 'general'
            ? <GeneralSettingsPanel copy={copy} draft={draft} setDraft={setDraft} themeMode={themeMode} onThemeModeChange={onThemeModeChange} onReset={resetGeneral} canReset={canReset} locked={settingsLocked} />
            : <>{section === 'context'
              ? <ContextSettingsPanel copy={copy} draft={draft} setDraft={setDraft} locked={settingsLocked} />
              : section === 'answers'
                ? <AnswersSettingsPanel copy={copy} draft={draft} setDraft={setDraft} locked={settingsLocked} />
                : section === 'models'
                  ? null
                  : section === 'keys'
                    ? <ApiKeysSettingsPanel copy={copy} active={section === 'keys'} refreshToken={keysRefreshToken} onRequestRemove={setKeyToRemove} onKeysChanged={() => onKeysChanged?.()} locked={settingsLocked} />
                    : section === 'history'
                      ? <SessionsSettingsPanel copy={copy} draft={draft} setDraft={setDraft} onClearHistory={() => setConfirmClearHistoryOpen(true)} historyRevision={historyRevision} locked={settingsLocked} />
                      : section === 'updates'
                        ? <UpdatesSettingsPanel copy={copy} status={updateStatus} onCheck={() => void client.updates.check()} onDownload={() => void client.updates.download()} onInstall={() => void client.updates.install()} installBlocked={updateInstallBlocked} />
                  : <><DialogDescription>{current.description}</DialogDescription><p className="mt-8 border-t border-ui-border pt-5 text-sm text-ui-text-muted">{copy.settingsSectionPlaceholder}</p></>}
          <div className={section === 'models' ? 'contents' : 'hidden'}><ModelsSettingsPanel copy={copy} draft={draft} setDraft={setDraft} onKeys={() => setSection('keys')} active={section === 'models'} locked={settingsLocked} /></div></>}
        </div>
        <SettingsActions exitLabel={copy.settingsClose} saveLabel={copy.settingsSaveAndExit} onExit={requestExit} onSave={() => void saveAndClose()} canSave={isDirty} locked={settingsLocked} lockedLabel={copy.settingsLockedWhileRecording} />
      </section>
    </div>
  </DialogContent></Dialog>
  <Dialog open={confirmCloseOpen} onOpenChange={(nextOpen) => { if (!nextOpen) setConfirmCloseOpen(false) }} disablePointerDismissal><DialogContent hideClose closeLabel={copy.closeDialog} className="max-w-sm space-y-4">
    <DialogHeader><DialogTitle>{copy.settingsConfirmSaveTitle}</DialogTitle><DialogDescription>{copy.settingsConfirmSaveDescription}</DialogDescription></DialogHeader>
    <div className="flex justify-end gap-2"><button type="button" className="flat-button h-8 rounded-md px-3 text-xs" onClick={() => setConfirmCloseOpen(false)}>{copy.cancel}</button><button type="button" className="flat-button h-8 rounded-md px-3 text-xs" onClick={closeWithoutSaving}>{copy.settingsDiscardChanges}</button><button type="button" className="ui-button-primary h-8 rounded-md px-3 text-xs font-medium transition" onClick={() => void saveAndClose()}>{copy.settingsSave}</button></div>
  </DialogContent></Dialog>
  <Dialog open={Boolean(keyToRemove)} onOpenChange={(nextOpen) => { if (!nextOpen && !removingKey) setKeyToRemove(null) }} disablePointerDismissal><DialogContent hideClose closeLabel={copy.closeDialog} className="max-w-sm space-y-4">
    <DialogHeader><DialogTitle>{copy.apiKeyRemoveTitle}</DialogTitle><DialogDescription>{copy.apiKeyRemoveDescription.replace('{provider}', keyToRemove?.label ?? '')}</DialogDescription></DialogHeader>
    <div className="flex justify-end gap-2"><button type="button" className="flat-button h-8 rounded-md px-3 text-xs" disabled={removingKey} onClick={() => setKeyToRemove(null)}>{copy.cancel}</button><button type="button" className="ui-button-danger h-8 rounded-md px-3 text-xs font-medium" disabled={removingKey} onClick={() => void removeKey()}>{removingKey ? copy.apiKeyRemoving : copy.apiKeyRemove}</button></div>
  </DialogContent></Dialog>
  <Dialog open={confirmClearHistoryOpen} onOpenChange={(nextOpen) => { if (!nextOpen && !clearingHistory) setConfirmClearHistoryOpen(false) }} disablePointerDismissal><DialogContent hideClose closeLabel={copy.closeDialog} className="max-w-sm space-y-4">
    <DialogHeader><DialogTitle>{copy.settingsHistoryClearTitle}</DialogTitle><DialogDescription>{copy.settingsHistoryClearConfirmDescription}</DialogDescription></DialogHeader>
    <div className="flex justify-end gap-2"><button type="button" className="flat-button h-8 rounded-md px-3 text-xs" disabled={clearingHistory} onClick={() => setConfirmClearHistoryOpen(false)}>{copy.cancel}</button><button type="button" className="ui-button-danger h-8 rounded-md px-3 text-xs font-medium" disabled={clearingHistory} onClick={() => void clearHistory()}>{clearingHistory ? copy.settingsHistoryClearing : copy.settingsClearHistory}</button></div>
  </DialogContent></Dialog></>
}
