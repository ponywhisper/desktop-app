import type { Dispatch, ReactElement, SetStateAction } from 'react'
import type { Copy } from '../../lib/i18n'
import { ContextWindowSlider } from './ContextWindowSlider'
import { SettingsField } from './SettingsField'
import { SettingsSelect } from './SettingsSelect'
import type { SettingsDraft } from './useSettingsDraft'

export function ContextSettingsPanel({ copy, draft, setDraft, locked = false }: { copy: Copy; draft: SettingsDraft; setDraft: Dispatch<SetStateAction<SettingsDraft>>; locked?: boolean }): ReactElement {
  const update = <Key extends keyof SettingsDraft>(key: Key, value: SettingsDraft[Key]): void => setDraft((current) => ({ ...current, [key]: value }))
  const topicOptions = [
    { value: 'Anything', label: copy.settingsTopicAny },
    { value: 'IT and programming', label: copy.settingsTopicItAndProgramming },
    { value: 'Business and finance', label: copy.settingsTopicBusinessAndFinance },
    { value: 'Science and creativity', label: copy.settingsTopicScienceAndCreativity },
    { value: 'Work and career', label: copy.settingsTopicWorkAndCareer },
    { value: 'Learning and development', label: copy.settingsTopicLearningAndDevelopment },
    { value: 'Health and psychology', label: copy.settingsTopicHealthAndPsychology },
    { value: 'Law and documents', label: copy.settingsTopicLawAndDocuments },
    { value: 'Society and politics', label: copy.settingsTopicSocietyAndPolitics },
    { value: 'Culture and entertainment', label: copy.settingsTopicCultureAndEntertainment },
    { value: 'Travel and sports', label: copy.settingsTopicTravelAndSports },
    { value: 'Home and everyday life', label: copy.settingsTopicHomeAndEverydayLife }
  ]
  const previousAnswersOptions = Array.from({ length: 10 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }))
  return <div className="min-h-0 flex-1 pr-3">
    <SettingsField label={copy.settingsConversationTopic} description={copy.settingsConversationTopicDescription} infoLabel={copy.details}>
      <SettingsSelect value={draft.topic} onChange={(value) => update('topic', value)} ariaLabel={copy.settingsConversationTopic} options={topicOptions} wide disabled={locked} />
    </SettingsField>
    <SettingsField label={copy.settingsContextWindow} description={copy.settingsContextWindowDescription} infoLabel={copy.details}>
      <ContextWindowSlider before={draft.contextWordsBefore} after={draft.contextWordsAfter} onBeforeChange={(value) => update('contextWordsBefore', value)} onAfterChange={(value) => update('contextWordsAfter', value)} beforeLabel={copy.settingsWordsBefore} anchorLabel={copy.settingsContextAnchor} afterLabel={copy.settingsWordsAfter} disabled={locked} />
    </SettingsField>
    <SettingsField label={copy.settingsPreviousAnswersCount} description={copy.settingsPreviousAnswersCountDescription} infoLabel={copy.details} last>
      <SettingsSelect value={String(Math.max(1, Math.min(10, draft.previousAnswersCount)))} onChange={(value) => update('previousAnswersCount', Number(value))} ariaLabel={copy.settingsPreviousAnswersCount} options={previousAnswersOptions} compact disabled={locked} />
    </SettingsField>
  </div>
}
