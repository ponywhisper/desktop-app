/// <reference types="vite/client" />

import type { PonyWhisperApi } from '../../shared/contracts'

declare global {
  interface Window {
    ponyWhisper?: PonyWhisperApi
  }
}
