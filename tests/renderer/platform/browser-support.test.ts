// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBrowserClient } from '../../../src/renderer/src/platform/browser-client'

afterEach(() => vi.restoreAllMocks())

describe('browser support link', () => {
  it('opens the page in the currently saved interface language', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const client = createBrowserClient()
    const { settings } = await client.app.bootstrap()
    await client.app.saveSettings({ ...settings, interfaceLanguage: 'Russian' })
    await expect(client.app.openSupport()).resolves.toBe(true)
    expect(open).toHaveBeenCalledExactlyOnceWith('https://ponywhisper.com/ru/support/', '_blank', 'noopener,noreferrer')
  })

  it('reports an opening error without exposing browser details', async () => {
    vi.spyOn(window, 'open').mockImplementation(() => { throw new Error('private browser detail') })
    await expect(createBrowserClient().app.openSupport()).resolves.toBe(false)
  })
})
