import { Globe, SunMedium } from 'lucide-react'
import type { ReactElement } from 'react'
import { Dialog, DialogContent, DialogTitle } from '../../components/ui/dialog'
import { SettingsSelect } from '../../features/settings/SettingsSelect'
import { copy, sortLanguageOptions, type InterfaceLanguage } from '../../lib/i18n'
import type { ThemeMode } from '../../lib/theme'

type Props = {
  open: boolean
  interfaceLanguage: InterfaceLanguage
  themeMode: ThemeMode
  saving: boolean
  onInterfaceLanguageChange: (language: InterfaceLanguage) => void
  onThemeModeChange: (theme: ThemeMode) => void
  onComplete: () => Promise<void>
}

/** First-launch setup for appearance and interface language. */
export function WelcomeDialog({ open, interfaceLanguage, themeMode, saving, onInterfaceLanguageChange, onThemeModeChange, onComplete }: Props): ReactElement {
  const t = copy[interfaceLanguage]
  return <Dialog open={open} onOpenChange={() => undefined} disablePointerDismissal>
    <DialogContent hideClose closeLabel={t.closeDialog} className="welcome-dialog">
      <div className="welcome-hero">
        <div aria-label="PonyWhisper" role="img" className="welcome-logo" />
        <DialogTitle className="welcome-brand-title">{t.welcomeTitle}</DialogTitle>
      </div>
      <div className="welcome-fields">
        <WelcomeField label={t.welcomeTheme} Icon={SunMedium}>
          <SettingsSelect value={themeMode} onChange={(value) => onThemeModeChange(value as ThemeMode)} ariaLabel={t.welcomeTheme} options={[{ value: 'system', label: t.settingsThemeSystem }, { value: 'dark', label: t.settingsThemeDark }, { value: 'light', label: t.settingsThemeLight }]} disabled={saving} />
        </WelcomeField>
        <WelcomeField label={t.welcomeInterfaceLanguage} Icon={Globe}>
          <SettingsSelect value={interfaceLanguage} onChange={(value) => onInterfaceLanguageChange(value as InterfaceLanguage)} ariaLabel={t.welcomeInterfaceLanguage} options={sortLanguageOptions([{ value: 'Russian', label: t.settingsLanguageRussian }, { value: 'English', label: t.settingsLanguageEnglish }, { value: 'zh-CN', label: t.settingsLanguageChinese }, { value: 'es', label: t.settingsLanguageSpanish }, { value: 'pt-BR', label: t.settingsLanguagePortugueseBrazil }, { value: 'de', label: t.settingsLanguageGerman }, { value: 'ja', label: t.settingsLanguageJapanese }, { value: 'tr', label: t.settingsLanguageTurkish }, { value: 'th', label: t.settingsLanguageThai }, { value: 'vi', label: t.settingsLanguageVietnamese }, { value: 'id', label: t.settingsLanguageIndonesian }, { value: 'fr', label: t.settingsLanguageFrench }, { value: 'it', label: t.settingsLanguageItalian }, { value: 'pl', label: t.settingsLanguagePolish }, { value: 'ro', label: t.settingsLanguageRomanian }, { value: 'nl', label: t.settingsLanguageDutch }, { value: 'ko', label: t.settingsLanguageKorean }])} disabled={saving} />
        </WelcomeField>
      </div>
      <button type="button" className="ui-button-primary welcome-submit" disabled={saving} onClick={() => void onComplete()}>{t.welcomeStart}</button>
    </DialogContent>
  </Dialog>
}

function WelcomeField({ label, Icon, children }: { label: string; Icon: typeof SunMedium; children: ReactElement }): ReactElement {
  return <div className="welcome-field"><p className="welcome-field-label"><Icon className="size-4 text-ui-text-muted" aria-hidden="true" />{label}</p>{children}</div>
}
