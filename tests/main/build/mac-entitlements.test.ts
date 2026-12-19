// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function entitlements(path: string): Record<string, boolean> {
  const xml = new DOMParser().parseFromString(readFileSync(path, 'utf8'), 'application/xml')
  const entries = [...xml.querySelectorAll('plist > dict > key')]
  return Object.fromEntries(entries.map((key) => [key.textContent ?? '', key.nextElementSibling?.tagName === 'true']))
}

describe('macOS signing entitlements', () => {
  it.each(['build/entitlements.mac.plist', 'build/entitlements.mac.adhoc.plist'])('allows audio input and Electron JIT in %s', (path) => {
    const values = entitlements(path)
    expect(values['com.apple.security.device.audio-input']).toBe(true)
    expect(values['com.apple.security.cs.allow-jit']).toBe(true)
  })

  it('limits the library validation exception to the ad-hoc signing profile', () => {
    expect(entitlements('build/entitlements.mac.plist')['com.apple.security.cs.disable-library-validation']).not.toBe(true)
    expect(entitlements('build/entitlements.mac.adhoc.plist')['com.apple.security.cs.disable-library-validation']).toBe(true)
  })
})
