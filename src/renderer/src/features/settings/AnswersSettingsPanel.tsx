import type { Dispatch, ReactElement, SetStateAction } from 'react'
import type { Copy } from '../../lib/i18n'
import { SettingsField } from './SettingsField'
import { SettingsSelect } from './SettingsSelect'
import type { SettingsDraft } from './useSettingsDraft'

export function AnswersSettingsPanel({ copy, draft, setDraft, locked = false }: { copy: Copy; draft: SettingsDraft; setDraft: Dispatch<SetStateAction<SettingsDraft>>; locked?: boolean }): ReactElement {
  const update = <Key extends keyof SettingsDraft>(key: Key, value: SettingsDraft[Key]): void => setDraft((current) => ({ ...current, [key]: value }))
  const sentenceOptions = (from: number, to: number): { value: string; label: string }[] => Array.from({ length: to - from + 1 }, (_, index) => ({ value: String(from + index), label: String(from + index) }))
  const briefOptions = sentenceOptions(1, 4)
  const detailedOptions = sentenceOptions(2, 6)
  const wordOptions = [5, 10, 15, 20, 25, 30].map((value) => ({ value: String(value), label: String(value) }))
  const styleOptions = [{ value: 'default', label: copy.settingsStyleDefault }, { value: 'plain', label: copy.settingsStylePlain }]
  return <div className="min-h-0 flex-1 pr-3">
    <SettingsField label={copy.settingsBriefStyle} description={copy.settingsBriefStyleDescription} infoLabel={copy.details} compact>
      <SettingsSelect value={draft.briefStyle} onChange={(value) => update('briefStyle', value)} ariaLabel={copy.settingsBriefStyle} options={styleOptions} disabled={locked} />
    </SettingsField>
    <SettingsField label={copy.settingsDetailedStyle} description={copy.settingsDetailedStyleDescription} infoLabel={copy.details} compact>
      <SettingsSelect value={draft.detailedStyle} onChange={(value) => update('detailedStyle', value)} ariaLabel={copy.settingsDetailedStyle} options={styleOptions} disabled={locked} />
    </SettingsField>
    <SettingsField label={copy.settingsBriefMaxSentences} description={copy.settingsBriefMaxSentencesDescription} infoLabel={copy.details} compact>
      <SettingsSelect value={String(Math.max(1, Math.min(4, draft.briefMaxSentences)))} onChange={(value) => update('briefMaxSentences', Number(value))} ariaLabel={copy.settingsBriefMaxSentences} options={briefOptions} compact disabled={locked} />
    </SettingsField>
    <SettingsField label={copy.settingsDetailedMaxSentences} description={copy.settingsDetailedMaxSentencesDescription} infoLabel={copy.details} compact>
      <SettingsSelect value={String(Math.max(2, Math.min(6, draft.detailedMaxSentences)))} onChange={(value) => update('detailedMaxSentences', Number(value))} ariaLabel={copy.settingsDetailedMaxSentences} options={detailedOptions} compact disabled={locked} />
    </SettingsField>
    <SettingsField label={copy.settingsMaxWordsPerSentence} description={copy.settingsMaxWordsPerSentenceDescription} infoLabel={copy.details} last compact>
      <SettingsSelect value={String(Math.max(5, Math.min(30, Math.round(draft.maxWordsPerSentence / 5) * 5)))} onChange={(value) => update('maxWordsPerSentence', Number(value))} ariaLabel={copy.settingsMaxWordsPerSentence} options={wordOptions} compact disabled={locked} />
    </SettingsField>
  </div>
}
