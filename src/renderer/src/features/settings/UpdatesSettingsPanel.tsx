import type { ReactElement } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { Copy } from '../../lib/i18n'
import { SettingsField } from './SettingsField'
import { type UpdateStatus, visualMockUpdateStatus } from './update-status'

export function UpdatesSettingsPanel({ copy, status = visualMockUpdateStatus, onCheck, onDownload, onInstall, installBlocked = false }: { copy: Copy; status?: UpdateStatus; onCheck?: () => void; onDownload?: () => void; onInstall?: () => void; installBlocked?: boolean }): ReactElement {
  return <div className="min-h-0 flex-1 pr-3">
    <SettingsField label={copy.settingsCurrentVersion}>
      <p className="mt-3 text-sm text-ui-text-meta">{copy.settingsVersionLabel.replace('{version}', status.currentVersion)}</p>
    </SettingsField>
    <SettingsField label={copy.settingsUpdates} last>
      <div className="mt-3">
        <p className="flex items-center gap-2 text-sm text-ui-text-meta" role="status">{status.state === 'downloading' || status.state === 'installing' ? <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : null}{status.state === 'available' ? copy.settingsUpdateAvailable.replace('{version}', status.availableVersion ?? '') : status.state === 'checking' ? copy.updateChecking : status.state === 'downloading' ? copy.updateDownloading.replace('{percent}', String(status.progress ?? 0)) : status.state === 'installing' ? copy.updateInstalling : status.state === 'downloaded' ? copy.updateReady : status.state === 'error' ? copy.updateError : status.state === 'unavailable' ? copy.updateUnavailable : copy.settingsUpToDate}</p>
        {status.state === 'available' ? <button type="button" onClick={onDownload} className="ui-button-primary mt-3 h-7 rounded-md px-2.5 text-[11px] font-medium transition">{copy.settingsUpdateDownload}</button> : null}
        {status.state === 'downloaded' ? <><button type="button" onClick={onInstall} disabled={installBlocked} className="ui-button-primary mt-3 h-7 rounded-md px-2.5 text-[11px] font-medium transition">{copy.updateInstall}</button>{installBlocked ? <p className="mt-2 text-xs text-ui-text-meta">{copy.updateFinishSession}</p> : null}</> : null}
        {status.state === 'error' || status.state === 'up-to-date' ? <button type="button" onClick={onCheck} className="ui-button-secondary mt-3 h-7 rounded-md px-2.5 text-[11px] font-medium">{copy.settingsCheckUpdates}</button> : null}
      </div>
    </SettingsField>
  </div>
}
