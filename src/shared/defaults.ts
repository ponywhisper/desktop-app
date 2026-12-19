import type { AppSettings, AudioMeter } from './contracts'
import defaultValues from '../../config/default-settings.json' with { type: 'json' }

type DefaultValues = Omit<AppSettings, 'aimodels' | 'onboardingCompleted' | 'interfaceLanguage' | 'conversationLanguage'>

/** Non-model defaults are kept in config/default-settings.json for one editable source of truth. */
const nonModelDefaults = defaultValues as DefaultValues

export const defaultSettings: AppSettings = {
  // The Electron main process replaces these with the system language on first launch.
  // Browser development and unsupported system languages fall back to English.
  onboardingCompleted: false,
  interfaceLanguage: 'English',
  conversationLanguage: 'en',
  ...nonModelDefaults,
  aimodels: {
    stt: { modelId: '', modeId: '' },
    base: { modelId: '', modeId: '' }
  }
}

export const initialMeters: AudioMeter[] = [
  { source: 'microphone', state: 'idle', level: 0 },
  { source: 'system', state: 'idle', level: 0 }
]
