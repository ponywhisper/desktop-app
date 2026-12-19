import { type Dispatch, type ReactElement, type SetStateAction, useEffect, useState } from 'react'
import type { Copy } from '../../lib/i18n'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'
import { SettingsField } from './SettingsField'
import { SettingsSelect } from './SettingsSelect'
import type { SettingsDraft } from './useSettingsDraft'

export function SessionsSettingsPanel({ copy, draft, setDraft, onClearHistory, historyRevision, locked = false }: { copy: Copy; draft: SettingsDraft; setDraft: Dispatch<SetStateAction<SettingsDraft>>; onClearHistory: () => void; historyRevision: number; locked?: boolean }): ReactElement {
  const client = usePonyWhisperClient()
  const [hasHistory, setHasHistory] = useState<boolean | null>(null)
  useEffect(() => { let cancelled = false; void client.sessions.list().then((sessions) => { if (!cancelled) setHasHistory(sessions.some((session) => session.status !== 'active')) }).catch(() => { if (!cancelled) setHasHistory(false) }); return () => { cancelled = true } }, [client, historyRevision])
  const retentionOptions = [
    { value: '0', label: copy.settingsRetentionNever },
    { value: '7', label: copy.settingsRetentionWeek },
    { value: '30', label: copy.settingsRetentionMonth },
    { value: '90', label: copy.settingsRetentionThreeMonths },
    { value: '365', label: copy.settingsRetentionYear }
  ]
  const retentionDays = retentionOptions.some((option) => option.value === String(draft.sessionRetentionDays)) ? draft.sessionRetentionDays : 30
  return <div className="min-h-0 flex-1 pr-3">
    <SettingsField label={copy.settingsSaveHistory} description={copy.settingsSaveHistoryDescription} infoLabel={copy.details}>
      <button type="button" role="switch" aria-label={copy.settingsSaveHistory} aria-checked={draft.saveSession} disabled={locked} onClick={() => setDraft((state) => ({ ...state, saveSession: !state.saveSession }))} className={`mt-3 inline-flex h-5 w-9 items-center rounded-full p-0.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus disabled:cursor-not-allowed disabled:opacity-45 ${draft.saveSession ? 'bg-ui-focus' : 'bg-ui-control'}`}><span className={`size-4 rounded-full bg-ui-surface-raised shadow-sm transition-transform ${draft.saveSession ? 'translate-x-4' : 'translate-x-0'}`} /></button>
    </SettingsField>
    <SettingsField label={copy.settingsAutoDelete} description={copy.settingsAutoDeleteDescription} infoLabel={copy.details}>
      <SettingsSelect value={String(retentionDays)} onChange={(value) => setDraft((state) => ({ ...state, sessionRetentionDays: Number(value) }))} ariaLabel={copy.settingsAutoDelete} options={retentionOptions} disabled={locked || !draft.saveSession} />
    </SettingsField>
    <SettingsField label={copy.settingsClearHistory} description={copy.settingsClearHistoryDescription} infoLabel={copy.details} last>
      <button type="button" disabled={locked || hasHistory !== true} onClick={onClearHistory} className="ui-button-danger-outline mt-3 h-7 rounded-md px-2.5 text-[11px] font-medium disabled:cursor-not-allowed">{copy.settingsClearHistory}</button>
    </SettingsField>
  </div>
}
