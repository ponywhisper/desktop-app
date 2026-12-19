/** The release API is queried separately because updater metadata does not expose the GitHub tag. */
export const PRODUCTION_LATEST_RELEASE_API = 'https://api.github.com/repos/ponywhisper/desktop-app/releases/latest'

/** Restrict the browser destination to the exact expected DMG in the matching stable release. */
export function manualMacDownloadUrl(release: unknown, version: string, arch: string): string | null {
  if (!/^\d+\.\d+\.\d+$/.test(version) || (arch !== 'arm64' && arch !== 'x64')) return null
  if (!release || typeof release !== 'object') return null
  const data = release as Record<string, unknown>
  if (data.draft !== false || data.prerelease !== false || (data.tag_name !== version && data.tag_name !== `v${version}`) || !Array.isArray(data.assets)) return null
  const name = `PonyWhisper-${version}${arch === 'arm64' ? '-arm64' : ''}.dmg`
  const expected = `https://github.com/ponywhisper/desktop-app/releases/download/${data.tag_name}/${name}`
  const found = data.assets.find((asset: unknown) => asset && typeof asset === 'object' && (asset as Record<string, unknown>).name === name) as Record<string, unknown> | undefined
  return found?.browser_download_url === expected ? expected : null
}

export async function openManualMacDownload(version: string, arch: string, openExternal: (url: string) => Promise<void>, request: typeof fetch = fetch): Promise<void> {
  const response = await request(PRODUCTION_LATEST_RELEASE_API, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error('Release lookup failed')
  const url = manualMacDownloadUrl(await response.json(), version, arch)
  if (!url) throw new Error('Matching macOS installer unavailable')
  await openExternal(url)
}
