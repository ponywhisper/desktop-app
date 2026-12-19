import type { AppSettings } from '../../shared/contracts'
import { supportUrl } from '../../shared/links'

/** Only open a localized project URL; the renderer cannot supply a destination. */
export async function openSupportPage(openExternal: (url: string) => Promise<void>, language: AppSettings['interfaceLanguage']): Promise<boolean> {
  try {
    await openExternal(supportUrl(language))
    return true
  } catch {
    return false
  }
}
