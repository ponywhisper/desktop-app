import type { PonyWhisperApi } from '../../../shared/contracts'

/** The renderer's sole host boundary, implemented by Electron and browser demo. */
export type PonyWhisperClient = PonyWhisperApi & {
  readonly runtime: 'electron' | 'browser'
}
