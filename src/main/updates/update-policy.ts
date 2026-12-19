import type { UpdateStatus } from '../../shared/contracts'

export type UpdateChannel = 'test' | 'production' | null

/** Enable updates only for known packaged products, never development or screenshot demos. */
export function updateChannel(packaged: boolean, platform: string, appName: string): UpdateChannel {
  if (!packaged) return null
  if (platform === 'win32' && appName === 'ponywhisper-update-test') return 'test'
  if ((platform === 'win32' || platform === 'darwin') && (appName === 'ponywhisper' || appName === 'PonyWhisper')) return 'production'
  return null
}

export function canInstallUpdate(enabled: boolean, status: UpdateStatus, recordingOpen: boolean, activeSources: number): boolean {
  return enabled && status.state === 'downloaded' && !recordingOpen && activeSources === 0
}
