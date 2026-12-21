import type { SttConnectionState } from '../../../../../shared/contracts'

export type SttConnectionNotice = 'lost' | 'restored' | null

/**
 * Aggregates source sockets into one user-facing STT availability state.
 *
 * A session can have independent microphone and system-audio sockets. Do not
 * claim recovery until every enabled socket that went offline is streaming.
 */
export class SttConnectionNotices {
  private readonly disconnected = new Set<string>()

  update(source: string, state: SttConnectionState): SttConnectionNotice {
    if (state === 'reconnecting' || state === 'error') {
      if (this.disconnected.has(source)) return null
      this.disconnected.add(source)
      return this.disconnected.size === 1 ? 'lost' : null
    }
    if (state === 'streaming' && this.disconnected.delete(source) && this.disconnected.size === 0) return 'restored'
    if (state === 'idle' && this.disconnected.delete(source) && this.disconnected.size === 0) return 'restored'
    return null
  }

  reset(): void { this.disconnected.clear() }
}
