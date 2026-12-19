import { describe, expect, it } from 'vitest'
import { canInstallUpdate, updateChannel } from '../../../src/main/updates/update-policy'

describe('update safety policy', () => {
  it('selects the production channel only for packaged normal Windows and macOS apps', () => {
    for (const platform of ['win32', 'darwin']) {
      expect(updateChannel(true, platform, 'ponywhisper')).toBe('production')
      expect(updateChannel(true, platform, 'PonyWhisper')).toBe('production')
      expect(updateChannel(false, platform, 'ponywhisper')).toBeNull()
      expect(updateChannel(true, platform, 'ponywhisper-screenshot-demo')).toBeNull()
      expect(updateChannel(true, platform, 'PonyWhisper Demo')).toBeNull()
      expect(updateChannel(true, platform, 'ponywhisper-arm64-test')).toBeNull()
      expect(updateChannel(true, platform, 'PonyWhisper ARM64 Test')).toBeNull()
    }
    expect(updateChannel(true, 'linux', 'ponywhisper')).toBeNull()
  })
  it('keeps the Windows test channel isolated', () => {
    expect(updateChannel(true, 'win32', 'ponywhisper-update-test')).toBe('test')
    expect(updateChannel(true, 'darwin', 'ponywhisper-update-test')).toBeNull()
  })
  it('rejects installation during a session, including paused, or active capture', () => {
    const ready = { state: 'downloaded' as const, currentVersion: '0.1.0' }
    expect(canInstallUpdate(true, ready, false, 0)).toBe(true)
    expect(canInstallUpdate(true, ready, true, 0)).toBe(false)
    expect(canInstallUpdate(true, ready, false, 1)).toBe(false)
    expect(canInstallUpdate(false, ready, false, 0)).toBe(false)
    expect(canInstallUpdate(true, { state: 'available', currentVersion: '0.1.0' }, false, 0)).toBe(false)
  })
})
