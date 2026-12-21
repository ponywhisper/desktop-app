import type { PonyWhisperClient } from './PonyWhisperClient'

export function createElectronClient(): PonyWhisperClient {
  if (!window.ponyWhisper) throw new Error('PonyWhisper Electron bridge is unavailable.')
  return { ...window.ponyWhisper, runtime: 'electron' }
}
