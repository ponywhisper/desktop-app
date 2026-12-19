import { describe, expect, it } from 'vitest'
import { createDetailedPrompt } from '../../../src/main/ai/openai-responses'
import { defaultSettings } from '../../../src/shared/defaults'

describe('detailed explanation prompt', () => {
  it('uses the selected language name rather than its storage code', () => {
    expect(createDetailedPrompt('A brief answer', { ...defaultSettings, conversationLanguage: 'pt-BR' })).toContain('Reply only in Brazilian Portuguese')
    expect(createDetailedPrompt('A brief answer', { ...defaultSettings, conversationLanguage: 'ro' })).toContain('Reply only in Romanian')
    expect(createDetailedPrompt('A brief answer', { ...defaultSettings, conversationLanguage: 'nl' })).toContain('Reply only in Dutch')
    expect(createDetailedPrompt('A brief answer', { ...defaultSettings, conversationLanguage: 'ko' })).toContain('Reply only in Korean')
  })
  it('requests a concise deeper explanation of the main term, name, or thesis', () => {
    const prompt = createDetailedPrompt('«Портов» — родительный падеж слова «порт»; здесь это перенаправление порта хоста на контейнер.', { ...defaultSettings, conversationLanguage: 'Russian' })

    expect(prompt).toContain('identify the main term, name, or thesis')
    expect(prompt).toContain('without repeating the text above')
    expect(prompt).toContain('Be concise and avoid filler.')
    expect(prompt).toContain('Russian')
  })
})
