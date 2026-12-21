import { Check, LoaderCircle, X } from 'lucide-react'
import { type Dispatch, type ReactElement, type SetStateAction, useEffect, useRef, useState } from 'react'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'
import { Tooltip } from '../../components/ui/tooltip'
import { SettingsField } from './SettingsField'
import { SettingsSelect, type SettingsSelectOption } from './SettingsSelect'
import type { SettingsDraft } from './useSettingsDraft'
import type { ModelCheckResult, ModelOption } from '../../../../shared/contracts'
import type { Copy } from '../../lib/i18n'

type Kind = 'stt' | 'base'
type Status = 'checking' | ModelCheckResult['state'] | null

const providerLabels: Record<string, string> = {
  deepgram: 'Deepgram',
  google: 'Google',
  openai: 'OpenAI',
  soniox: 'Soniox'
}

function providerLabel(provider: string): string {
  return providerLabels[provider] ?? `${provider.slice(0, 1).toUpperCase()}${provider.slice(1)}`
}

export function ModelsSettingsPanel({ copy, draft, setDraft, onKeys, active, locked = false }: { copy: Copy; draft: SettingsDraft; setDraft: Dispatch<SetStateAction<SettingsDraft>>; onKeys: () => void; active: boolean; locked?: boolean }): ReactElement {
  const client = usePonyWhisperClient()
  const [options, setOptions] = useState<Record<Kind, ModelOption[]>>({ stt: [], base: [] })
  const [providersSelected, setProvidersSelected] = useState<Record<Kind, string>>({ stt: '', base: '' })
  const [status, setStatus] = useState<Record<Kind, Status>>({ stt: null, base: null })
  const checkVersion = useRef<Record<Kind, number>>({ stt: 0, base: 0 })
  const check = async (kind: Kind, modelId: string): Promise<void> => {
    const version = ++checkVersion.current[kind]
    setStatus((state) => ({ ...state, [kind]: 'checking' }))
    try {
      const result = await client.models.check(kind, modelId)
      if (checkVersion.current[kind] === version) setStatus((state) => ({ ...state, [kind]: result.state }))
    } catch {
      if (checkVersion.current[kind] === version) setStatus((state) => ({ ...state, [kind]: 'unavailable' }))
    }
  }
  useEffect(() => { for (const kind of ['stt', 'base'] as const) void client.models.list(kind).then((items) => setOptions((state) => ({ ...state, [kind]: items }))) }, [client])
  useEffect(() => {
    if (!active) return
    for (const kind of ['stt', 'base'] as const) {
      const modelId = draft.aimodels[kind].modelId
      if (modelId) void check(kind, modelId)
      else setStatus((state) => ({ ...state, [kind]: null }))
    }
  }, [active])
  useEffect(() => { for (const kind of ['stt', 'base'] as const) { const provider = providersSelected[kind]; const matches = options[kind].filter((item) => item.provider === provider); if (provider && matches.length === 1 && draft.aimodels[kind].modelId !== matches[0].id) { const modelId = matches[0].id; setDraft((state) => ({ ...state, aimodels: { ...state.aimodels, [kind]: { ...state.aimodels[kind], modelId } } })); void check(kind, modelId) } } }, [options, providersSelected])
  useEffect(() => { if (active) return; const invalid = (kind: Kind) => status[kind] === 'missing-key' || status[kind] === 'invalid-key'; if (!invalid('stt') && !invalid('base')) return; setProvidersSelected((state) => ({ stt: invalid('stt') ? '' : state.stt, base: invalid('base') ? '' : state.base })); setStatus((state) => ({ stt: invalid('stt') ? null : state.stt, base: invalid('base') ? null : state.base })); setDraft((state) => ({ ...state, aimodels: { ...state.aimodels, stt: invalid('stt') ? { ...state.aimodels.stt, modelId: '' } : state.aimodels.stt, base: invalid('base') ? { ...state.aimodels.base, modelId: '' } : state.aimodels.base } })) }, [active])
  const marker = (value: Status) => value === 'checking' ? <span className="mt-2 flex size-8 items-center justify-center"><LoaderCircle className="size-4 animate-spin" /></span> : value === 'available' ? <Tooltip content={copy.modelCheckReady}><Check className="size-4 text-ui-success" aria-hidden="true" /></Tooltip> : value ? <span className="mt-2 flex size-8 items-center justify-center"><X className="size-4 text-ui-danger" /></span> : null
  const note = (value: Status): string | null => {
    if (!value || value === 'checking') return null
    const messages: Partial<Record<Exclude<Status, null>, string>> = { unavailable: copy.modelCheckUnavailable, offline: copy.modelCheckOffline, 'rate-limited': copy.modelCheckRateLimited, 'provider-error': copy.modelCheckProviderError }
    return messages[value] ?? null
  }
  const field = (kind: Kind, label: string, description: string, last = false) => { const selected = draft.aimodels[kind].modelId; const provider = providersSelected[kind] || options[kind].find((item) => item.id === selected)?.provider || ''; const modelStatus = selected ? status[kind] : null; const providers: SettingsSelectOption[] = [{ value: '', label: copy.settingsSelectProvider }, ...[...new Set(options[kind].map((item) => item.provider))].map((value) => ({ value, label: providerLabel(value) }))]; const models = [{ value: '', label: copy.settingsSelectModel }, ...options[kind].filter((item) => item.provider === provider).map(({ id, label }) => ({ value: id, label }))]; const choose = (value: string) => { setDraft((state) => ({ ...state, aimodels: { ...state.aimodels, [kind]: { ...state.aimodels[kind], modelId: value } } })); if (value) void check(kind, value); else { checkVersion.current[kind] += 1; setStatus((state) => ({ ...state, [kind]: null })) } }; return <SettingsField label={label} description={description} infoLabel={copy.details} last={last}><p className="mt-3 text-xs font-medium text-neutral-600 dark:text-neutral-300">{copy.settingsModelProvider}</p><SettingsSelect value={provider} onChange={(value) => { setProvidersSelected((state) => ({ ...state, [kind]: value })); const matches = options[kind].filter((item) => item.provider === value); if (matches.length === 1) choose(matches[0].id); else choose('') }} ariaLabel={`${copy.settingsModelProvider} ${label}`} options={providers} wide disabled={locked} /><p className="mt-3 text-xs font-medium text-neutral-600 dark:text-neutral-300">{copy.settingsModelAi}</p><div className="flex items-center gap-2"><SettingsSelect value={selected} onChange={choose} ariaLabel={label} options={models} wide disabled={locked || !provider || modelStatus === 'checking' || modelStatus === 'missing-key' || modelStatus === 'invalid-key'} />{marker(modelStatus)}</div>{modelStatus === 'invalid-key' ? <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{copy.modelCheckInvalidKey} <button type="button" disabled={locked} onClick={onKeys} className="text-neutral-700 transition hover:text-neutral-950 disabled:cursor-not-allowed disabled:opacity-45 dark:text-neutral-200 dark:hover:text-white">{copy.modelCheckKeyLabel} {provider}.</button></p> : modelStatus === 'missing-key' ? <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{copy.modelCheckMissingKey} <button type="button" disabled={locked} onClick={onKeys} className="text-neutral-700 transition hover:text-neutral-950 disabled:cursor-not-allowed disabled:opacity-45 dark:text-neutral-200 dark:hover:text-white">{copy.modelCheckKeyLabel} {provider}.</button></p> : note(modelStatus) ? <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{note(modelStatus)}</p> : null}</SettingsField> }
  return <div className="min-h-0 flex-1 pr-3">{field('stt', copy.settingsSttModel, copy.settingsSttModelDescription)}{field('base', copy.settingsQaModel, copy.settingsQaModelDescription, true)}</div>
}
