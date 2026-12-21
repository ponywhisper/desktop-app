import type { AppSettings } from './contracts'

/** Keep the destination restricted to known interface languages and our own site. */
const supportLocales: Record<AppSettings['interfaceLanguage'], string> = {
  English: 'en', Russian: 'ru', 'zh-CN': 'zh-CN', es: 'es', 'pt-BR': 'pt-BR', de: 'de', ja: 'ja', tr: 'tr', th: 'th', vi: 'vi', id: 'id', fr: 'fr', it: 'it', pl: 'pl', ro: 'ro', nl: 'nl', ko: 'ko'
}

export function supportUrl(language: AppSettings['interfaceLanguage']): string {
  const locale = Object.hasOwn(supportLocales, language) ? supportLocales[language] : 'en'
  return `https://ponywhisper.com/${locale}/support/`
}
