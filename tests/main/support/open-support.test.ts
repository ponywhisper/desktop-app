import { describe, expect, it, vi } from 'vitest'
import { openSupportPage } from '../../../src/main/support/open-support'
import { supportUrl } from '../../../src/shared/links'
import type { AppSettings } from '../../../src/shared/contracts'

describe('support link', () => {
  it.each([
    ['English', 'en'], ['Russian', 'ru'], ['zh-CN', 'zh-CN'], ['es', 'es'], ['pt-BR', 'pt-BR'],
    ['de', 'de'], ['ja', 'ja'], ['tr', 'tr'], ['th', 'th'], ['vi', 'vi'], ['id', 'id'],
    ['fr', 'fr'], ['it', 'it'], ['pl', 'pl'], ['ro', 'ro'], ['nl', 'nl'], ['ko', 'ko']
  ] as const)('opens the support page for %s', async (language, locale) => {
    const openExternal = vi.fn(async (_url: string) => {})
    await expect(openSupportPage(openExternal, language)).resolves.toBe(true)
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(`https://ponywhisper.com/${locale}/support/`)
  })

  it('falls back to English for unexpected values', () => {
    expect(supportUrl('../example' as AppSettings['interfaceLanguage'])).toBe('https://ponywhisper.com/en/support/')
  })

  it('returns a stable failure without exposing the system error', async () => {
    await expect(openSupportPage(async () => { throw new Error('private system detail') }, 'English')).resolves.toBe(false)
  })
})
