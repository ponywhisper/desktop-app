import { type Dispatch, type SetStateAction, useEffect, useState } from 'react'
import type { AppSettings } from '../../../../shared/contracts'
import { defaultSettings } from '../../../../shared/defaults'

export type SettingsDraft = AppSettings

function draftFrom(settings?: AppSettings): SettingsDraft {
  return settings ?? defaultSettings
}

function resetTarget(current: SettingsDraft): SettingsDraft {
  return {
    ...defaultSettings,
    interfaceLanguage: current.interfaceLanguage,
    conversationLanguage: current.conversationLanguage,
    topic: current.topic,
    audioMode: current.audioMode,
    aimodels: current.aimodels
  }
}

/** Holds every settings section in one unsaved copy until persistence is connected to the host API. */
export function useSettingsDraft(open: boolean, settings?: AppSettings): { draft: SettingsDraft; setDraft: Dispatch<SetStateAction<SettingsDraft>>; reset: () => void; load: (next?: AppSettings) => void; isDirty: boolean; canReset: boolean; markSaved: () => void } {
  const [draft, setDraft] = useState<SettingsDraft>(() => draftFrom(settings))
  const [baseline, setBaseline] = useState<SettingsDraft>(() => draftFrom(settings))
  const load = (next?: AppSettings): void => {
    const resolved = draftFrom(next)
    setDraft(resolved)
    setBaseline(resolved)
  }
  const reset = (): void => setDraft(resetTarget)
  useEffect(() => { if (open) load(settings) }, [open, settings])
  const isDirty = JSON.stringify(draft) !== JSON.stringify(baseline)
  const canReset = JSON.stringify(draft) !== JSON.stringify(resetTarget(draft))
  return { draft, setDraft, reset, load, isDirty, canReset, markSaved: () => setBaseline(draft) }
}
