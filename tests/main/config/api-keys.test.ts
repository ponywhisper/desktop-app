import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { listApiKeyProviders, removeApiKey, saveApiKey, type ModelsCatalog } from '../../../src/main/config/load-config'

const catalog: ModelsCatalog = { schemaVersion: 1, providers: {
  openai: { keyRef: 'openaiApiKey' },
  deepgram: { keyRef: 'deepgramApiKey' },
  noKey: {}
} }

let directory = ''
afterEach(() => { if (directory) rmSync(directory, { recursive: true, force: true }); directory = '' })

describe('API-key storage', () => {
  it('lists providers without exposing key values', () => {
    directory = mkdtempSync(join(tmpdir(), 'ponywhisper-keys-'))
    writeFileSync(join(directory, 'keys.json'), JSON.stringify({ openaiApiKey: 'private-value', deepgramApiKey: '' }))

    expect(listApiKeyProviders(catalog, directory)).toEqual([
      { id: 'openai', label: 'OpenAI', configured: true },
      { id: 'deepgram', label: 'Deepgram', configured: false }
    ])
  })

  it('writes a key to the provider keyRef and preserves other entries', () => {
    directory = mkdtempSync(join(tmpdir(), 'ponywhisper-keys-'))
    writeFileSync(join(directory, 'keys.json'), JSON.stringify({ openaiApiKey: 'existing' }))

    saveApiKey(catalog, directory, 'deepgram', '  new-secret  ')

    expect(JSON.parse(readFileSync(join(directory, 'keys.json'), 'utf8'))).toEqual({ openaiApiKey: 'existing', deepgramApiKey: 'new-secret' })
  })

  it('replaces the current key for one provider without adding another entry', () => {
    directory = mkdtempSync(join(tmpdir(), 'ponywhisper-keys-'))
    writeFileSync(join(directory, 'keys.json'), JSON.stringify({ deepgramApiKey: 'existing' }))

    saveApiKey(catalog, directory, 'deepgram', 'another')

    expect(JSON.parse(readFileSync(join(directory, 'keys.json'), 'utf8'))).toEqual({ deepgramApiKey: 'another' })
  })

  it('removes only the requested provider key', () => {
    directory = mkdtempSync(join(tmpdir(), 'ponywhisper-keys-'))
    writeFileSync(join(directory, 'keys.json'), JSON.stringify({ openaiApiKey: 'existing', deepgramApiKey: 'remove-me' }))

    removeApiKey(catalog, directory, 'deepgram')

    expect(JSON.parse(readFileSync(join(directory, 'keys.json'), 'utf8'))).toEqual({ openaiApiKey: 'existing' })
  })
})
