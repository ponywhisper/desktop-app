export const conversationLanguages = {
  ru: { english: 'Russian', gemini: 'ru-RU' }, en: { english: 'English', gemini: 'en-US' },
  zh: { english: 'Mandarin Chinese', gemini: 'cmn-Hans-CN' }, es: { english: 'Spanish', gemini: 'es-ES' },
  'pt-BR': { english: 'Brazilian Portuguese', gemini: 'pt-BR' }, de: { english: 'German', gemini: 'de-DE' },
  ja: { english: 'Japanese', gemini: 'ja-JP' }, tr: { english: 'Turkish', gemini: 'tr-TR' },
  th: { english: 'Thai', gemini: 'th-TH' }, vi: { english: 'Vietnamese', gemini: 'vi-VN' },
  id: { english: 'Indonesian', gemini: 'id-ID' }, fr: { english: 'French', gemini: 'fr-FR' },
  it: { english: 'Italian', gemini: 'it-IT' }, ko: { english: 'Korean', gemini: 'ko-KR' },
  ar: { english: 'Arabic', gemini: 'ar-EG' }, hi: { english: 'Hindi', gemini: 'hi-IN' },
  uk: { english: 'Ukrainian', gemini: 'uk-UA' }, pl: { english: 'Polish', gemini: 'pl-PL' }, ro: { english: 'Romanian', gemini: 'ro-RO' }, nl: { english: 'Dutch', gemini: 'nl-NL' }
} as const

export type ConversationLanguage = keyof typeof conversationLanguages

export function normalizeConversationLanguage(value: unknown): ConversationLanguage {
  if (typeof value !== 'string') return 'en'
  const normalized = value.trim().toLowerCase()
  if (normalized === 'zh-cn' || normalized === 'zh-hans' || normalized === 'zh-hans-cn') return 'zh'
  if (normalized === 'russian' || normalized.startsWith('рус')) return 'ru'
  if (normalized === 'english' || normalized.startsWith('анг')) return 'en'
  return (Object.keys(conversationLanguages) as ConversationLanguage[]).find((code) => code.toLowerCase() === normalized) ?? 'en'
}

export function baseLanguageCode(value: string): string {
  return normalizeConversationLanguage(value).split('-')[0]
}
