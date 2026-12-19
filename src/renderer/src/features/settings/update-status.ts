/**
 * Contract shared by the application shell and the Updates settings section.
 *
 * The test updater provides live state through IPC. This fallback is used by
 * isolated UI tests before a host response has arrived.
 */
export type { UpdateStatus } from '../../../../shared/contracts'
import type { UpdateStatus } from '../../../../shared/contracts'

export const visualMockUpdateStatus: UpdateStatus = {
  // The visual fixture must never create a false update notification in a
  // distributable build. Tests pass the `available` variant explicitly.
  state: 'up-to-date',
  currentVersion: '0.1.0'
}

export function hasAvailableUpdate(status: UpdateStatus): boolean {
  return ['available', 'downloading', 'downloaded'].includes(status.state)
}
