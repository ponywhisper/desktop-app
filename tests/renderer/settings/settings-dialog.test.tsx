// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsDialog } from '../../../src/renderer/src/features/settings/SettingsDialog'
import { UpdatesSettingsPanel } from '../../../src/renderer/src/features/settings/UpdatesSettingsPanel'
import { copy } from '../../../src/renderer/src/lib/i18n'
import { PonyWhisperClientProvider } from '../../../src/renderer/src/platform/PonyWhisperProvider'
import { createBrowserClient } from '../../../src/renderer/src/platform/browser-client'
import { defaultSettings } from '../../../src/shared/defaults'

describe('SettingsDialog', () => {
  afterEach(cleanup)
  const selectedModels = { ...defaultSettings, aimodels: { stt: { modelId: 'soniox.stt-rt-v6', modeId: 'default' }, base: { modelId: 'openai.gpt-6-luna', modeId: 'fast' } } }

  it('lists English first and sorts the remaining native language names in both settings selectors', async () => {
    const user = userEvent.setup({ document })
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.English} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)
    for (const label of ['Interface language', 'Conversation language']) {
      await user.click(screen.getByLabelText(label))
      const names = (await screen.findAllByRole('option')).map((option) => option.textContent?.trim() ?? '')
      expect(names[0]).toBe('English')
      expect(names.slice(1)).toEqual([...names.slice(1)].sort(new Intl.Collator('en', { sensitivity: 'base' }).compare))
      await user.keyboard('{Escape}')
    }
  })

  it('keeps the effective English dictionary complete relative to Russian', () => {
    expect(Object.keys(copy.English).sort()).toEqual(Object.keys(copy.Russian).sort())
    expect(Object.keys(copy['zh-CN']).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.es).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy['pt-BR']).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.de).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.ja).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.tr).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.th).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.vi).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.id).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.fr).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.it).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.pl).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.ro).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.nl).sort()).toEqual(Object.keys(copy.English).sort())
    expect(Object.keys(copy.ko).sort()).toEqual(Object.keys(copy.English).sort())
  })

  it.each([
    ['Russian', 'Язык беседы', '日本語'],
    ['English', 'Conversation language', '日本語'],
    ['zh-CN', '对话语言', '日本語'],
    ['es', 'Idioma de la conversación', '日本語'],
    ['pt-BR', 'Idioma da conversa', '日本語'],
    ['de', 'Gesprächssprache', '日本語'],
    ['ja', '会話の言語', '日本語'],
    ['tr', 'Konuşma dili', '日本語'],
    ['th', 'ภาษาการสนทนา', '日本語'],
    ['vi', 'Ngôn ngữ hội thoại', '日本語'],
    ['id', 'Bahasa percakapan', '日本語'],
    ['fr', 'Langue de la conversation', '日本語'],
    ['it', 'Lingua della conversazione', '日本語'],
    ['pl', 'Język rozmowy', '日本語'],
    ['ro', 'Limba conversației', 'Română'],
    ['nl', 'Gesprekstaal', 'Nederlands'],
    ['ko', '대화 언어', '한국어']
  ] as const)('lists conversation languages in %s', async (language, label, japanese) => {
    const user = userEvent.setup({ document })
    const settings = { ...defaultSettings, interfaceLanguage: language }
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy[language]} settings={settings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)
    await user.click(screen.getByLabelText(label))
    expect(await screen.findByRole('option', { name: japanese })).toBeTruthy()
    await user.keyboard('{Escape}')
  })

  it('shows the same theme help in English as in Russian', async () => {
    const user = userEvent.setup({ document })
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.English} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'Details: Theme' }))
    expect(screen.getByText(/follows the macOS or Windows appearance setting/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Details: Interface language' }))
    expect(screen.getByText(/does not change the speech-recognition language/)).toBeTruthy()
  })

  it('keeps settings read-only while recording, except for the immediate theme control', () => {
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} settingsLocked /></PonyWhisperClientProvider>)

    expect(screen.getByText('Для изменения настроек остановите сессию.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Сохранить и выйти' })).toBeNull()
    expect((screen.getByLabelText('Язык интерфейса') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Тема') as HTMLButtonElement).disabled).toBe(false)
  })

  it('localizes all labels in the English AI-model settings section', async () => {
    const user = userEvent.setup({ document })
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.English} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'AI models' }))
    expect(screen.getByRole('heading', { name: 'AI models' })).toBeTruthy()
    expect(screen.getByText('STT model')).toBeTruthy()
    expect(screen.getByText('QA model')).toBeTruthy()
    expect(screen.getAllByText('Provider')).toHaveLength(2)
    expect(screen.getAllByText('AI model')).toHaveLength(2)
  })

  it('renders general setting controls and applies a theme choice immediately', async () => {
    const user = userEvent.setup({ document })
    const onThemeModeChange = vi.fn()
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={onThemeModeChange} /></PonyWhisperClientProvider>)

    await waitFor(() => expect(screen.getByLabelText('Устройство').textContent).toContain('Динамики'))
    expect(screen.getByRole('heading', { name: 'Основные настройки' })).toBeTruthy()
    expect(screen.getByLabelText('Тема').textContent).toContain('Тёмная')
    expect(screen.getByLabelText('Язык интерфейса').textContent).toContain('English')
    expect(screen.getByLabelText('Язык беседы').textContent).toContain('English')
    expect(screen.getByLabelText('Устройство').textContent).toContain('Динамики')
    expect(screen.getByText('Сброс настроек')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Сбросить настройки' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Закрыть' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Сохранить и выйти' })).toBeTruthy()

    await user.click(screen.getByLabelText('Тема'))
    await waitFor(async () => user.click(screen.getByRole('option', { name: 'Светлая' })))
    expect(onThemeModeChange).toHaveBeenCalledWith('light')
  })

  it('keeps the conversation topic and audio mode when resetting settings', async () => {
    const user = userEvent.setup({ document })
    const settings = { ...defaultSettings, topic: 'Business and finance', audioMode: 'headphones' as const, briefMaxSentences: 7 }
    const client = createBrowserClient()
    vi.spyOn(client.app, 'bootstrap').mockResolvedValue({ platform: 'test', settings, meters: [] })
    render(<PonyWhisperClientProvider client={client}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={settings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await waitFor(() => expect(screen.getByLabelText('Устройство').textContent).toContain('Наушники'))
    await user.click(screen.getByRole('button', { name: 'Сбросить настройки' }))
    expect(screen.getByLabelText('Устройство').textContent).toContain('Наушники')
    await user.click(screen.getByRole('button', { name: 'Контекст' }))
    expect(screen.getByLabelText('Тема беседы').textContent).toContain('Бизнес и финансы')
    await user.click(screen.getByRole('button', { name: 'Ответы' }))
    expect(screen.getByLabelText('Предложений в краткой подсказке').textContent).toContain(String(defaultSettings.briefMaxSentences))
  })

  it('keeps the context anchor fixed between independently editable transcript windows', async () => {
    const user = userEvent.setup({ document })
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'Контекст' }))

    expect(screen.getByRole('heading', { name: 'Контекст бесед' })).toBeTruthy()
    await waitFor(() => expect(screen.getByLabelText('Тема беседы').textContent).toContain('Общее'))
    const before = screen.getByRole('slider', { name: 'слов до' })
    const after = screen.getByRole('slider', { name: 'слов после' })
    expect(before.getAttribute('min')).toBe('0')
    expect(before.getAttribute('max')).toBe('60')
    expect(before.getAttribute('value')).toBe('10')
    expect(after.getAttribute('min')).toBe('0')
    expect(after.getAttribute('max')).toBe('60')
    expect(after.getAttribute('value')).toBe('40')
    before.focus()
    await user.keyboard('[ArrowLeft]')
    expect(before.getAttribute('value')).toBe('9')
    expect(screen.getByText('Якорь')).toBeTruthy()
    expect(screen.getByLabelText('Предыдущие ответы').textContent).toContain(String(defaultSettings.previousAnswersCount))
    expect(screen.queryByText(/Слово-якорь — это слово в стенограмме/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Подробнее: Окно контекста' }))
    expect(screen.getByText(/Слово-якорь — это слово в стенограмме/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Подробнее: Предыдущие ответы' }))
    expect(screen.getByText(/сколько предыдущих кратких подсказок/)).toBeTruthy()
  })

  it('edits response-length constraints in the answers section', async () => {
    const user = userEvent.setup({ document })
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'Ответы' }))

    expect(screen.getByRole('heading', { name: 'Формат и стиль ответов' })).toBeTruthy()
    expect(screen.getByLabelText('Стиль краткой подсказки').textContent).toContain('По умолчанию')
    expect(screen.getByLabelText('Стиль подробного пояснения').textContent).toContain('По умолчанию')
    const brief = screen.getByLabelText('Предложений в краткой подсказке')
    const detailed = screen.getByLabelText('Предложений в подробном пояснении')
    const words = screen.getByLabelText('Максимум слов в предложении')
    expect(brief.textContent).toContain(String(defaultSettings.briefMaxSentences))
    expect(detailed.textContent).toContain(String(defaultSettings.detailedMaxSentences))
    expect(words.textContent).toContain(String(defaultSettings.maxWordsPerSentence))
  })

  it('reloads saved settings on every open and asks before discarding a draft', async () => {
    const user = userEvent.setup({ document })
    const client = createBrowserClient()
    const savedSettings = { ...defaultSettings, conversationLanguage: 'English' as const }
    const bootstrap = vi.spyOn(client.app, 'bootstrap').mockResolvedValue({ platform: 'test', settings: savedSettings, meters: [] })
    const onOpenChange = vi.fn()
    render(<PonyWhisperClientProvider client={client}><SettingsDialog open onOpenChange={onOpenChange} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await waitFor(() => expect(bootstrap).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByLabelText('Язык беседы').textContent).toContain('English'))

    await user.click(screen.getByRole('button', { name: 'Контекст' }))
    const before = screen.getByRole('slider', { name: 'слов до' })
    before.focus()
    await user.keyboard('[ArrowLeft]')
    await user.click(screen.getByRole('button', { name: 'Закрыть окно' }))

    expect(screen.getByRole('heading', { name: 'Сохранить изменения?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(onOpenChange).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Закрыть окно' }))
    await user.click(screen.getByRole('button', { name: 'Не сохранять' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('rechecks both selected models whenever the AI models section opens', async () => {
    const user = userEvent.setup({ document })
    const client = createBrowserClient()
    const check = vi.spyOn(client.models, 'check')
    vi.spyOn(client.app, 'bootstrap').mockResolvedValue({ platform: 'test', settings: selectedModels, meters: [] })
    render(<PonyWhisperClientProvider client={client}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={selectedModels} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'AI-модели' }))
    await waitFor(() => {
      expect(check).toHaveBeenCalledWith('stt', selectedModels.aimodels.stt.modelId)
      expect(check).toHaveBeenCalledWith('base', selectedModels.aimodels.base.modelId)
    })
  })

  it('shows a distinct network message when a model check cannot reach the provider', async () => {
    const user = userEvent.setup({ document })
    const client = createBrowserClient()
    vi.spyOn(client.models, 'check').mockResolvedValue({ state: 'offline' })
    vi.spyOn(client.app, 'bootstrap').mockResolvedValue({ platform: 'test', settings: selectedModels, meters: [] })
    render(<PonyWhisperClientProvider client={client}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={selectedModels} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'AI-модели' }))
    expect(await screen.findAllByText('Не удалось подключиться к сервису. Проверьте интернет-соединение и повторите попытку.')).toHaveLength(2)
  })

  it('keeps the settings dialog open when a selected provider has an invalid API key', async () => {
    const user = userEvent.setup({ document })
    const client = createBrowserClient()
    vi.spyOn(client.models, 'list').mockImplementation(async (kind) => kind === 'stt'
      ? [{ id: 'deepgram.nova-3', label: 'nova-3', provider: 'deepgram', kind }]
      : [{ id: 'openai.gpt-6-luna', label: 'gpt-6-luna', provider: 'openai', kind }])
    vi.spyOn(client.models, 'check').mockResolvedValue({ state: 'invalid-key' })
    render(<PonyWhisperClientProvider client={client}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'AI-модели' }))
    await user.click(await screen.findByLabelText('Провайдер STT-модель'))
    const deepgram = await screen.findByText('Deepgram')
    await waitFor(() => expect(getComputedStyle(deepgram).pointerEvents).toBe('auto'))
    await user.click(deepgram)

    expect(await screen.findByRole('heading', { name: 'AI-модели' })).toBeTruthy()
    expect(screen.getByLabelText('STT-модель').textContent).toContain('nova-3')
    expect((await screen.findAllByText(/Не удалось подтвердить ключ/)).length).toBeGreaterThan(0)
  })

  it('configures session history and confirms before clearing it', async () => {
    const user = userEvent.setup({ document })
    const client = createBrowserClient()
    const clearHistory = vi.spyOn(client.sessions, 'clearHistory')
    vi.spyOn(client.sessions, 'list').mockResolvedValue([{ id: 'saved-session', title: 'Saved session', startedAt: '2026-12-12T00:00:00.000Z', audioMode: 'speakers', status: 'finished', segmentCount: 1 }])
    render(<PonyWhisperClientProvider client={client}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.Russian} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'Сессии' }))
    expect(screen.getByRole('heading', { name: 'Сессии' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Сохранять историю' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByLabelText('Автоудаление').textContent).toContain('30 дней')
    const clearButton = screen.getByRole('button', { name: 'Очистить историю' })
    await waitFor(() => expect((clearButton as HTMLButtonElement).disabled).toBe(false))
    await user.click(clearButton)
    expect(screen.getByRole('heading', { name: 'Очистить историю сессий?' })).toBeTruthy()
    await user.click(screen.getAllByRole('button', { name: 'Очистить историю' }).at(-1)!)
    await waitFor(() => expect(clearHistory).toHaveBeenCalledOnce())
  })

  it('shows an up-to-date state without an update action', async () => {
    const user = userEvent.setup({ document })
    render(<PonyWhisperClientProvider client={createBrowserClient()}><SettingsDialog open onOpenChange={vi.fn()} copy={copy.English} settings={defaultSettings} themeMode="dark" onThemeModeChange={vi.fn()} updateStatus={{ state: 'up-to-date', currentVersion: '0.1.0' }} /></PonyWhisperClientProvider>)

    await user.click(screen.getByRole('button', { name: 'Updates' }))
    expect(screen.getByRole('heading', { name: 'Updates' })).toBeTruthy()
    expect(screen.getByText('Version 0.1.0')).toBeTruthy()
    expect(screen.getByText('You’re up to date.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
  })

  it('renders the available-update action below its message', () => {
    render(<UpdatesSettingsPanel copy={copy.English} status={{ state: 'available', currentVersion: '0.1.0', availableVersion: '0.1.1' }} />)

    expect(screen.getByText('Update 0.1.1 is available')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy()
  })

  it.each(['Russian', 'English'] as const)('shows update progress in %s', (language) => {
    const { rerender } = render(<UpdatesSettingsPanel copy={copy[language]} status={{ state: 'downloading', currentVersion: '0.1.0', progress: 42 }} />)
    expect(screen.getByRole('status').textContent).toContain(copy[language].updateDownloading.replace('{percent}', '42'))
    rerender(<UpdatesSettingsPanel copy={copy[language]} status={{ state: 'installing', currentVersion: '0.1.0' }} />)
    expect(screen.getByRole('status').textContent).toContain(copy[language].updateInstalling)
    expect(screen.queryByRole('button', { name: copy[language].updateInstall })).toBeNull()
  })

  it.each(['Russian', 'English', 'zh-CN', 'es', 'pt-BR', 'de', 'ja', 'tr', 'th', 'vi', 'id', 'fr', 'it', 'pl', 'ro'] as const)('localizes update errors and session protection in %s', (language) => {
    const { rerender } = render(<UpdatesSettingsPanel copy={copy[language]} status={{ state: 'error', currentVersion: '0.1.0' }} />)
    expect(screen.getByText(copy[language].updateError)).toBeTruthy()
    expect(screen.getByRole('button', { name: copy[language].settingsCheckUpdates })).toBeTruthy()
    rerender(<UpdatesSettingsPanel copy={copy[language]} status={{ state: 'downloaded', currentVersion: '0.1.0' }} installBlocked />)
    expect(screen.getByText(copy[language].updateFinishSession)).toBeTruthy()
    expect((screen.getByRole('button', { name: copy[language].updateInstall }) as HTMLButtonElement).disabled).toBe(true)
  })
})
