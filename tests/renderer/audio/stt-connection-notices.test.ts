import { describe, expect, it } from 'vitest'
import { SttConnectionNotices } from '../../../src/renderer/src/features/audio/lib/stt-connection-notices'

describe('STT connection notices', () => {
  it('reports one outage and one recovery per source', () => {
    const notices = new SttConnectionNotices()

    expect(notices.update('system', 'reconnecting')).toBe('lost')
    expect(notices.update('system', 'reconnecting')).toBeNull()
    expect(notices.update('system', 'error')).toBeNull()
    expect(notices.update('system', 'streaming')).toBe('restored')
    expect(notices.update('system', 'streaming')).toBeNull()
  })

  it('waits for every disconnected source before reporting recovery', () => {
    const notices = new SttConnectionNotices()

    expect(notices.update('microphone', 'reconnecting')).toBe('lost')
    expect(notices.update('system', 'reconnecting')).toBeNull()
    expect(notices.update('microphone', 'streaming')).toBeNull()
    expect(notices.update('system', 'streaming')).toBe('restored')
  })

  it('clears an outage when its source is intentionally stopped', () => {
    const notices = new SttConnectionNotices()

    expect(notices.update('system', 'reconnecting')).toBe('lost')
    expect(notices.update('system', 'idle')).toBe('restored')
  })
})
