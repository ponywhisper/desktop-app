import { useEffect, useState } from 'react'
import type { AppSettings, ModelKind } from '../../../../shared/contracts'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'

export type ModelReadiness = 'checking' | 'ready' | 'missing-both' | 'missing-stt' | 'missing-qa'

/** Verifies that both selected models are available with the currently saved keys. */
export function useModelReadiness(settings: AppSettings | undefined, revision: number): ModelReadiness {
  const client = usePonyWhisperClient()
  const [readiness, setReadiness] = useState<ModelReadiness>('checking')
  const sttModelId = settings?.aimodels.stt.modelId
  const qaModelId = settings?.aimodels.base.modelId

  useEffect(() => {
    let cancelled = false
    if (!sttModelId && !qaModelId) { setReadiness('missing-both'); return }
    setReadiness('checking')
    const check = async (kind: ModelKind, modelId: string | undefined): Promise<boolean> => {
      if (!modelId) return false
      try { return (await client.models.check(kind, modelId)).state === 'available' } catch { return false }
    }
    void Promise.all([check('stt', sttModelId), check('base', qaModelId)]).then(([sttReady, qaReady]) => {
      if (cancelled) return
      setReadiness(sttReady && qaReady ? 'ready' : sttReady ? 'missing-qa' : qaReady ? 'missing-stt' : 'missing-both')
    })
    return () => { cancelled = true }
  }, [client, qaModelId, revision, sttModelId])

  return readiness
}
