// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../src/renderer/src/app/App'
import { PonyWhisperClientProvider } from '../../../src/renderer/src/platform/PonyWhisperProvider'
import type { PonyWhisperClient } from '../../../src/renderer/src/platform/PonyWhisperClient'
import { defaultSettings, initialMeters } from '../../../src/shared/defaults'
import type { AudioSource, ModelCheckResult, SavedSession, SessionDetails, TranscriptUpdate } from '../../../src/shared/contracts'
import { copy } from '../../../src/renderer/src/lib/i18n'

const savedSession: SavedSession = { id: 'd7e07ab8-7ea0-4e6d-8874-aedeb384913f', title: 'Saved meeting', startedAt: '2026-01-01T00:00:00.000Z', audioMode: 'headphones', status: 'finished', segmentCount: 1 }
const savedDetails: SessionDetails = { session: savedSession, transcriptSegments: [{ id: 'segment', sessionId: savedSession.id, sequence: 1, source: 'system', text: 'Saved transcript', createdAt: savedSession.startedAt }], gptAnswers: [] }

class ResizeObserverMock { observe(): void {} unobserve(): void {} disconnect(): void {} }
Object.defineProperty(window, 'ResizeObserver', { writable: true, value: ResizeObserverMock })
Object.defineProperty(HTMLElement.prototype, 'scrollTo', { writable: true, value: vi.fn() })

function createClient(options: { sessions?: SavedSession[]; details?: SessionDetails; failSource?: AudioSource; modelChecks?: Partial<Record<'stt' | 'base', ModelCheckResult>>; onboardingCompleted?: boolean; interfaceLanguage?: 'Russian' | 'English' } = {}) {
  let transcriptListener: ((update: TranscriptUpdate) => void) | undefined
  const audioStart = vi.fn(async (source: AudioSource) => {
    if (source === options.failSource) throw new Error(`${source} unavailable`)
    return { source, state: 'waiting' as const, inputLevel: 0, targetFormat: { sampleRateHz: 48_000, channels: 1 as const, encoding: 'pcm_f32le' as const, chunkMs: 20 }, chunksForwarded: 0, chunksGated: 0 }
  })
  const sessions = {
    list: vi.fn(async () => options.sessions ?? []),
    get: vi.fn(async () => options.details ?? null),
    resume: vi.fn(async (id: string) => options.details?.session.id === id ? options.details.session : null),
    delete: vi.fn(async () => undefined),
    clearHistory: vi.fn(async () => undefined),
    finishCurrent: vi.fn(async () => undefined)
  }
  const settings = { ...defaultSettings, onboardingCompleted: options.onboardingCompleted ?? true, interfaceLanguage: options.interfaceLanguage ?? 'Russian', conversationLanguage: 'Russian', aimodels: { stt: { modelId: 'soniox.stt-rt-v6', modeId: 'default' }, base: { modelId: 'openai.gpt-6-luna', modeId: 'fast' } } }
  const client: PonyWhisperClient = {
    runtime: 'browser',
    app: { bootstrap: vi.fn(async () => ({ platform: 'test', settings, meters: initialMeters })), saveSettings: vi.fn(async (nextSettings) => nextSettings), openSupport: vi.fn(async () => true) },
    updates: { getStatus: vi.fn(async () => ({ state: 'unavailable' as const, currentVersion: '0.1.0' })), check: vi.fn(async () => {}), download: vi.fn(async () => {}), install: vi.fn(async () => false), onStatus: vi.fn(() => () => {}) },
    models: { list: vi.fn(async () => []), check: vi.fn(async (kind: 'stt' | 'base') => options.modelChecks?.[kind] ?? { state: 'available' as const }) },
    keys: { list: vi.fn(async () => []), save: vi.fn(async () => []), remove: vi.fn(async () => []), check: vi.fn(async () => ({ state: 'available' as const })) },
    permissions: { requestMicrophone: vi.fn(async () => true) },
    audio: { startSource: audioStart, stopSource: vi.fn(async (source: AudioSource) => ({ source, state: 'waiting' as const, inputLevel: 0, targetFormat: { sampleRateHz: 48_000, channels: 1 as const, encoding: 'pcm_f32le' as const, chunkMs: 20 }, chunksForwarded: 0, chunksGated: 0 })), pushPcm: vi.fn(), onStatus: vi.fn(() => () => undefined) },
    stt: { onStatus: vi.fn(() => () => undefined), onTranscript: vi.fn((listener) => { transcriptListener = listener; return () => undefined }) },
    explanation: { explain: vi.fn(), explainDetailed: vi.fn() },
    sessions,
    capture: { start: vi.fn(), stop: vi.fn(), onMeter: vi.fn(() => () => undefined) }
  }
  return { client, audioStart, sessions, emitTranscript: (update: TranscriptUpdate) => transcriptListener?.(update) }
}

function renderApp(client: PonyWhisperClient): void { render(<PonyWhisperClientProvider client={client}><App /></PonyWhisperClientProvider>) }

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise })
  return { promise, resolve }
}

afterEach(() => cleanup())

describe('session lifecycle UI', () => {
  it.each([
    ['Russian', 'Поддержать проект', 'Не удалось открыть страницу поддержки. Попробуйте ещё раз.'],
    ['English', 'Support project', 'Could not open the support page. Please try again.']
  ] as const)('opens support and localizes failures in %s', async (language, button, error) => {
    const user = userEvent.setup()
    const { client } = createClient({ interfaceLanguage: language })
    vi.mocked(client.app.openSupport).mockResolvedValueOnce(false)
    renderApp(client)
    await user.click(await screen.findByRole('button', { name: button }))
    expect(client.app.openSupport).toHaveBeenCalledOnce()
    expect(await screen.findByText(error)).toBeTruthy()
  })

  it('opens support directly without showing the old placeholder dialog', async () => {
    const user = userEvent.setup()
    const { client } = createClient()
    renderApp(client)
    await user.click(await screen.findByRole('button', { name: 'Поддержать проект' }))
    expect(client.app.openSupport).toHaveBeenCalledOnce()
    expect(screen.queryByText('Скоро добавим варианты поддержки.')).toBeNull()
  })

  it('persists the selected interface language when initial setup is completed', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)

    expect(await screen.findByRole('heading', { name: 'Добро пожаловать в PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByLabelText('Язык интерфейса'))
    await user.click(await screen.findByText('English'))
    await user.click(screen.getByRole('button', { name: 'Get started' }))

    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'English', conversationLanguage: 'en', onboardingCompleted: true })))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Welcome to PonyWhisper' })).toBeNull())
  })

  it('sets the conversation language to Russian when completing Russian onboarding', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByRole('button', { name: 'Начать' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'Russian', conversationLanguage: 'ru', onboardingCompleted: true })))
  })

  it('sets both languages when simplified Chinese is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: '简体中文' }))
    expect(await screen.findByRole('heading', { name: '欢迎使用 PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: '开始使用' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'zh-CN', conversationLanguage: 'zh', onboardingCompleted: true })))
  })

  it('sets both languages when Spanish is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Español' }))
    expect(await screen.findByRole('heading', { name: 'Bienvenido a PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Empezar' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'es', conversationLanguage: 'es', onboardingCompleted: true })))
  })

  it('sets both languages when Brazilian Portuguese is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Português (Brasil)' }))
    expect(await screen.findByRole('heading', { name: 'Boas-vindas ao PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Começar' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'pt-BR', conversationLanguage: 'pt-BR', onboardingCompleted: true })))
  })

  it('sets both languages when German is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Deutsch' }))
    expect(await screen.findByRole('heading', { name: 'Willkommen bei PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Loslegen' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'de', conversationLanguage: 'de', onboardingCompleted: true })))
  })

  it('sets both languages when Japanese is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: '日本語' }))
    expect(await screen.findByRole('heading', { name: 'PonyWhisper へようこそ' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: '始める' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'ja', conversationLanguage: 'ja', onboardingCompleted: true })))
  })

  it('sets both languages when Turkish is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Türkçe' }))
    expect(await screen.findByRole('heading', { name: 'PonyWhisper’a hoş geldiniz' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Başla' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'tr', conversationLanguage: 'tr', onboardingCompleted: true })))
  })

  it('sets both languages when Thai is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'ไทย' }))
    expect(await screen.findByRole('heading', { name: 'ยินดีต้อนรับสู่ PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'เริ่มต้น' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'th', conversationLanguage: 'th', onboardingCompleted: true })))
  })

  it('sets both languages when Vietnamese is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Tiếng Việt' }))
    expect(await screen.findByRole('heading', { name: 'Chào mừng đến với PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'vi', conversationLanguage: 'vi', onboardingCompleted: true })))
  })

  it('sets both languages when Indonesian is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Bahasa Indonesia' }))
    expect(await screen.findByRole('heading', { name: 'Selamat datang di PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Mulai' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'id', conversationLanguage: 'id', onboardingCompleted: true })))
  })

  it('sets both languages when French is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Français' }))
    expect(await screen.findByRole('heading', { name: 'Bienvenue dans PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Commencer' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'fr', conversationLanguage: 'fr', onboardingCompleted: true })))
  })

  it('sets both languages when Italian is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Italiano' }))
    expect(await screen.findByRole('heading', { name: 'Benvenuto in PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Inizia' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'it', conversationLanguage: 'it', onboardingCompleted: true })))
  })

  it('sets both languages when Polish is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Polski' }))
    expect(await screen.findByRole('heading', { name: 'Witaj w PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Rozpocznij' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'pl', conversationLanguage: 'pl', onboardingCompleted: true })))
  })

  it('sets both languages when Romanian is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Română' }))
    expect(await screen.findByRole('heading', { name: 'Bine ai venit în PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Începe' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'ro', conversationLanguage: 'ro', onboardingCompleted: true })))
  })

  it('sets both languages when Dutch is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: 'Nederlands' }))
    expect(await screen.findByRole('heading', { name: 'Welkom bij PonyWhisper' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aan de slag' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'nl', conversationLanguage: 'nl', onboardingCompleted: true })))
  })

  it('sets both languages when Korean is selected at first launch', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ onboardingCompleted: false })
    renderApp(client)
    await user.click(await screen.findByLabelText('Язык интерфейса'))
    await user.click(await screen.findByRole('option', { name: '한국어' }))
    expect(await screen.findByRole('heading', { name: 'PonyWhisper에 오신 것을 환영합니다' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: '시작하기' }))
    await waitFor(() => expect(client.app.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ interfaceLanguage: 'ko', conversationLanguage: 'ko', onboardingCompleted: true })))
  })

  it('uses specific localized labels for the channel mute controls', async () => {
    const { client } = createClient()
    renderApp(client)

    expect(await screen.findByLabelText('Отключить микрофон')).toBeTruthy()
    expect(screen.getByLabelText('Отключить системный звук')).toBeTruthy()
  })

  it('runs Play → Pause → Resume → Stop and clears the current session through the host client', async () => {
    const user = userEvent.setup()
    const { client, audioStart, sessions } = createClient()
    renderApp(client)
    const play = await screen.findByLabelText('Начать сессию')
    await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false))

    await user.click(play)
    await waitFor(() => expect(audioStart).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Запущено')).toBeTruthy()
    await user.click(screen.getByLabelText('Приостановить сессию'))
    await waitFor(() => expect(screen.getByText('Готово к запуску')).toBeTruthy())
    await user.click(screen.getByLabelText('Начать сессию'))
    await waitFor(() => expect(audioStart).toHaveBeenCalledTimes(4))
    await user.click(screen.getByLabelText('Завершить сессию'))
    expect(screen.getByRole('heading', { name: 'Остановить сессию?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Пауза' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^Завершить$/ }))

    await waitFor(() => expect(sessions.finishCurrent).toHaveBeenCalledOnce())
    expect(screen.getByText('Готово к запуску')).toBeTruthy()
  })

  it('keeps the original stop choice with a loader instead of morphing into idle confirmation', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient()
    const completion = deferred<undefined>()
    sessions.finishCurrent.mockImplementationOnce(async () => completion.promise)
    renderApp(client)
    await user.click(await screen.findByLabelText('Начать сессию'))
    await waitFor(() => expect(screen.getByText('Запущено')).toBeTruthy())

    await user.click(screen.getByLabelText('Завершить сессию'))
    await user.click(screen.getByRole('button', { name: /^Завершить$/ }))

    expect(screen.getByRole('heading', { name: 'Остановить сессию?' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Завершить сессию?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Останавливаем…' }).querySelector('.animate-spin')).toBeTruthy()
    completion.resolve(undefined)
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Остановить сессию?' })).toBeNull())
    await waitFor(() => expect(screen.getByText('Готово к запуску')).toBeTruthy())
  })

  it('keeps the original stop choice with a loader while pausing', async () => {
    const user = userEvent.setup()
    const { client } = createClient()
    const completion = deferred<any>()
    client.audio.stopSource = vi.fn(async () => completion.promise)
    renderApp(client)
    await user.click(await screen.findByLabelText('Начать сессию'))
    await waitFor(() => expect(screen.getByText('Запущено')).toBeTruthy())

    await user.click(screen.getByLabelText('Завершить сессию'))
    await user.click(screen.getByRole('button', { name: 'Пауза' }))

    expect(screen.getByRole('heading', { name: 'Остановить сессию?' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Завершить сессию?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ставим на паузу…' }).querySelector('.animate-spin')).toBeTruthy()
    completion.resolve({ source: 'microphone', state: 'waiting', inputLevel: 0, targetFormat: { sampleRateHz: 48_000, channels: 1, encoding: 'pcm_f32le', chunkMs: 20 }, chunksForwarded: 0, chunksGated: 0 })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Остановить сессию?' })).toBeNull())
    expect(screen.getByText('Готово к запуску')).toBeTruthy()
  })

  it.each(['Russian', 'English'] as const)('recovers from a shutdown failure with localized feedback in %s', async (language) => {
    const user = userEvent.setup()
    const { client } = createClient({ interfaceLanguage: language })
    client.audio.stopSource = vi.fn(async () => { throw new Error('private shutdown detail') })
    renderApp(client)
    await user.click(await screen.findByLabelText(copy[language].startSession))
    await waitFor(() => expect(screen.getByText(copy[language].sessionActive)).toBeTruthy())
    await user.click(screen.getByLabelText(copy[language].pauseSession))
    await waitFor(() => expect(screen.getByText(copy[language].audioErrorChannelChangeFailed)).toBeTruthy())
    expect(screen.getByText(copy[language].sessionActive)).toBeTruthy()
    expect(screen.queryByText('private shutdown detail')).toBeNull()
    expect((screen.getByLabelText(copy[language].pauseSession) as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps the session paused if saving the finished session fails', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient()
    sessions.finishCurrent.mockRejectedValueOnce(new Error('private storage detail'))
    renderApp(client)
    await user.click(await screen.findByLabelText(copy.Russian.startSession))
    await waitFor(() => expect(screen.getByText(copy.Russian.sessionActive)).toBeTruthy())
    await user.click(screen.getByLabelText(copy.Russian.endSession))
    await user.click(screen.getByRole('button', { name: /^Завершить$/ }))
    await waitFor(() => expect(screen.getByText(copy.Russian.audioErrorChannelChangeFailed)).toBeTruthy())
    expect(screen.queryByText('private storage detail')).toBeNull()
    expect((screen.getByLabelText(copy.Russian.startSession) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByLabelText(copy.Russian.endSession) as HTMLButtonElement).disabled).toBe(false)
  })

  it('can retry a failed pipeline shutdown after capture has already stopped', async () => {
    const user = userEvent.setup()
    const { client } = createClient()
    vi.mocked(client.audio.stopSource).mockRejectedValueOnce(new Error('temporary failure'))
    renderApp(client)
    await user.click(await screen.findByLabelText(copy.Russian.startSession))
    await waitFor(() => expect(screen.getByText(copy.Russian.sessionActive)).toBeTruthy())
    await user.click(screen.getByLabelText(copy.Russian.pauseSession))
    await screen.findByText(copy.Russian.audioErrorChannelChangeFailed)
    await user.click(screen.getByLabelText(copy.Russian.pauseSession))
    await waitFor(() => expect(screen.queryByText(copy.Russian.audioErrorChannelChangeFailed)).toBeNull())
    expect(screen.getByText(copy.Russian.sessionIdle)).toBeTruthy()
    expect(client.audio.stopSource).toHaveBeenCalledTimes(4)
  })

  it('pauses rather than finishes when chosen from the stop confirmation', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient()
    renderApp(client)
    await user.click(await screen.findByLabelText('Начать сессию'))
    await waitFor(() => expect(screen.getByText('Запущено')).toBeTruthy())

    await user.click(screen.getByLabelText('Завершить сессию'))
    await user.click(screen.getByRole('button', { name: 'Пауза' }))

    await waitFor(() => expect(screen.getByText('Готово к запуску')).toBeTruthy())
    expect(sessions.finishCurrent).not.toHaveBeenCalled()

    await user.click(screen.getByLabelText('Завершить сессию'))
    expect(screen.getByRole('heading', { name: 'Завершить сессию?' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Пауза' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
  })

  it('ignores a late STT transcript frame after finishing a session', async () => {
    const user = userEvent.setup()
    const { client, audioStart, emitTranscript } = createClient()
    renderApp(client)
    await user.click(await screen.findByLabelText('Начать сессию'))
    await waitFor(() => expect(audioStart).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByText('Запущено')).toBeTruthy())
    await waitFor(() => expect(client.stt.onTranscript).toHaveBeenCalledOnce())
    await user.click(screen.getByLabelText('Завершить сессию'))
    await user.click(screen.getByRole('button', { name: /^Завершить$/ }))
    act(() => emitTranscript({ source: 'system', finalText: 'Late old text', interimText: '', finalDelta: 'Late old text' }))

    expect(screen.queryByText('Late old text')).toBeNull()
  })

  it('allows reopening the paused session from history while protecting it from deletion', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ sessions: [savedSession], details: savedDetails })
    sessions.list.mockResolvedValueOnce([savedSession]).mockResolvedValueOnce([{ ...savedSession, status: 'active' }])
    renderApp(client)
    await user.click(await screen.findByLabelText('История сессий'))
    await user.click(await screen.findByRole('button', { name: 'Открыть сессию: Saved meeting' }))
    await waitFor(() => expect(sessions.resume).toHaveBeenCalledTimes(1))
    await user.click(screen.getByLabelText('История сессий'))
    const open = await screen.findByRole('button', { name: 'Открыть сессию: Saved meeting' })
    expect((open as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByLabelText('Удалить сессию: Saved meeting') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('Скачать стенограмму: Saved meeting') as HTMLButtonElement).disabled).toBe(true)
    await user.click(open)
    await waitFor(() => expect(sessions.resume).toHaveBeenCalledTimes(2))
  })

  it('opens a saved session from history and switches to it after confirming an active recording stop', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ sessions: [savedSession], details: savedDetails })
    renderApp(client)
    const play = await screen.findByLabelText('Начать сессию')
    await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false))
    await user.click(play)
    await waitFor(() => expect(screen.getByText('Запущено')).toBeTruthy())
    await user.click(screen.getByLabelText('История сессий'))
    await screen.findByText('Saved meeting')
    await user.click(screen.getByRole('button', { name: 'Открыть сессию: Saved meeting' }))
    await screen.findByText('Перейти к другой сессии?')
    await user.click(screen.getByRole('button', { name: 'Да, завершить и перейти' }))

    await waitFor(() => expect(sessions.finishCurrent).toHaveBeenCalledOnce())
    expect(sessions.resume).toHaveBeenCalledWith(savedSession.id)
    expect(sessions.get).toHaveBeenCalledWith(savedSession.id)
    expect(screen.getByText('Готово к запуску')).toBeTruthy()
  })

  it('shows a single spinner in the switch button while opening a saved session', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ sessions: [savedSession], details: savedDetails })
    const completion = deferred<undefined>()
    sessions.finishCurrent.mockImplementationOnce(async () => completion.promise)
    renderApp(client)
    await user.click(await screen.findByLabelText('Начать сессию'))
    await waitFor(() => expect(screen.getByText('Запущено')).toBeTruthy())
    await user.click(screen.getByLabelText('История сессий'))
    await user.click(await screen.findByRole('button', { name: 'Открыть сессию: Saved meeting' }))
    await user.click(screen.getByRole('button', { name: 'Да, завершить и перейти' }))

    expect(screen.getByRole('heading', { name: 'Перейти к другой сессии?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Переходим…' }).querySelector('.animate-spin')).toBeTruthy()
    completion.resolve(undefined)
    await waitFor(() => expect(sessions.resume).toHaveBeenCalledWith(savedSession.id))
  })

  it('shows a single-channel start failure and returns the session to idle', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ failSource: 'system' })
    renderApp(client)
    await user.click(await screen.findByLabelText('Начать сессию'))

    expect(await screen.findByText('Не удалось начать сессию.')).toBeTruthy()
    expect(screen.getByText('Готово к запуску')).toBeTruthy()
    expect(sessions.finishCurrent).toHaveBeenCalledOnce()
  })

  it('asks for confirmation before deleting a saved session', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ sessions: [savedSession], details: savedDetails })
    renderApp(client)
    await user.click(await screen.findByLabelText('История сессий'))
    await screen.findByText('Saved meeting')
    await user.click(await screen.findByLabelText('Удалить сессию: Saved meeting'))
    expect(await screen.findByText('Удалить сессию?')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^Удалить$/ }))
    await waitFor(() => expect(sessions.delete).toHaveBeenCalledWith(savedSession.id))
  })

  it('downloads an individual saved-session transcript', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ sessions: [savedSession], details: savedDetails })
    const createObjectURL = vi.fn(() => 'blob:transcript')
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    renderApp(client)
    await user.click(await screen.findByLabelText('История сессий'))
    await user.click(await screen.findByLabelText('Скачать стенограмму: Saved meeting'))

    await waitFor(() => expect(sessions.get).toHaveBeenCalledWith(savedSession.id))
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })

  it('clears completed history after confirmation', async () => {
    const user = userEvent.setup()
    const { client, sessions } = createClient({ sessions: [savedSession], details: savedDetails })
    renderApp(client)
    await user.click(await screen.findByLabelText('История сессий'))
    await screen.findByText('Saved meeting')
    await user.click(screen.getByRole('button', { name: 'Очистить историю' }))
    expect(await screen.findByText('Очистить историю сессий?')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^Очистить историю$/ }))
    await waitFor(() => expect(sessions.clearHistory).toHaveBeenCalledOnce())
  })

  it('asks to connect both models and opens the models settings section', async () => {
    const user = userEvent.setup()
    const { client } = createClient({ modelChecks: { stt: { state: 'missing-key', provider: 'soniox' }, base: { state: 'missing-key', provider: 'openai' } } })
    renderApp(client)
    expect(await screen.findByText('Подключите')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'AI-модели' }))
    expect(await screen.findByText('STT-модель')).toBeTruthy()
  })

  it('identifies the missing model when only one model is available', async () => {
    const { client } = createClient({ modelChecks: { stt: { state: 'missing-key', provider: 'soniox' }, base: { state: 'available' } } })
    renderApp(client)
    expect(await screen.findByRole('button', { name: 'STT-модель' })).toBeTruthy()
  })

  it('keeps Play disabled until both models are available', async () => {
    const { client } = createClient({ modelChecks: { stt: { state: 'available' }, base: { state: 'missing-key', provider: 'openai' } } })
    renderApp(client)
    expect(await screen.findByRole('button', { name: 'QA-модель' })).toBeTruthy()
    expect((screen.getByLabelText('Начать сессию') as HTMLButtonElement).disabled).toBe(true)
  })
})
