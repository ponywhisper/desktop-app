import { describe, expect, it, vi } from 'vitest'
import { manualMacDownloadUrl, openManualMacDownload, PRODUCTION_LATEST_RELEASE_API } from '../../../src/main/updates/manual-mac-download'

const version = '0.1.1'
const url = (name: string) => `https://github.com/ponywhisper/desktop-app/releases/download/v${version}/${name}`
const release = { tag_name: `v${version}`, draft: false, prerelease: false, assets: [
  { name: `PonyWhisper-${version}-arm64.dmg`, browser_download_url: url(`PonyWhisper-${version}-arm64.dmg`) },
  { name: `PonyWhisper-${version}.dmg`, browser_download_url: url(`PonyWhisper-${version}.dmg`) }
] }

describe('manual macOS update', () => {
  it('selects the matching architecture from the current stable release', () => {
    expect(manualMacDownloadUrl(release, version, 'arm64')).toBe(url(`PonyWhisper-${version}-arm64.dmg`))
    expect(manualMacDownloadUrl(release, version, 'x64')).toBe(url(`PonyWhisper-${version}.dmg`))
    expect(manualMacDownloadUrl(release, version, 'ia32')).toBeNull()
  })
  it('rejects stale releases, prereleases, unsafe destinations and missing installers', () => {
    expect(manualMacDownloadUrl(release, '0.1.2', 'arm64')).toBeNull()
    expect(manualMacDownloadUrl({ ...release, prerelease: true }, version, 'arm64')).toBeNull()
    expect(manualMacDownloadUrl({ ...release, draft: true }, version, 'arm64')).toBeNull()
    expect(manualMacDownloadUrl({ ...release, assets: [] }, version, 'arm64')).toBeNull()
    expect(manualMacDownloadUrl({ ...release, assets: [{ ...release.assets[0], browser_download_url: 'https://example.com/file.dmg' }] }, version, 'arm64')).toBeNull()
  })
  it('opens the validated DMG download and reports lookup errors', async () => {
    const request = vi.fn(async () => ({ ok: true, json: async () => release }) as Response) as unknown as typeof fetch
    const open = vi.fn(async (_url: string) => {})
    await openManualMacDownload(version, 'arm64', open, request)
    expect(request).toHaveBeenCalledWith(PRODUCTION_LATEST_RELEASE_API, expect.any(Object))
    expect(open).toHaveBeenCalledExactlyOnceWith(url(`PonyWhisper-${version}-arm64.dmg`))
    await expect(openManualMacDownload('0.1.2', 'arm64', open, request)).rejects.toThrow()
  })
  it('reports network and browser failures without starting an installation', async () => {
    const unavailable = vi.fn(async () => ({ ok: false }) as Response) as unknown as typeof fetch
    const open = vi.fn(async (_url: string) => {})
    await expect(openManualMacDownload(version, 'x64', open, unavailable)).rejects.toThrow()
    expect(open).not.toHaveBeenCalled()
    const request = vi.fn(async () => ({ ok: true, json: async () => release }) as Response) as unknown as typeof fetch
    await expect(openManualMacDownload(version, 'x64', async () => { throw new Error('browser unavailable') }, request)).rejects.toThrow()
  })
})
