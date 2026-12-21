import { describe, expect, it } from 'vitest'
import { copy } from '../../../src/renderer/src/lib/i18n'
import { AudioCaptureError } from '../../../src/renderer/src/features/audio/lib/audio-capture-error'
import { audioErrorText } from '../../../src/renderer/src/features/audio/lib/audio-error-text'

describe('audio capture error localization', () => {
  it('uses the active interface language for the system-audio permission guidance', () => {
    const failure = new AudioCaptureError('systemAudioUnavailable')

    expect(audioErrorText(failure, copy.English, 'fallback')).toContain('System Audio Recording Only')
    expect(audioErrorText(failure, copy.Russian, 'fallback')).toContain('System Audio Recording Only')
  })

  it('does not expose unknown browser or OS error text to the user', () => {
    expect(audioErrorText(new Error('raw operating-system detail'), copy.English, copy.English.audioErrorSessionStartFailed))
      .toBe('Could not start the session.')
  })

  it('localizes an unavailable microphone AudioWorklet', () => {
    const failure = new AudioCaptureError('microphoneProcessingUnavailable')

    expect(audioErrorText(failure, copy.English, 'fallback')).toContain('microphone audio processing')
    expect(audioErrorText(failure, copy.Russian, 'fallback')).toContain('обработку аудио микрофона')
    expect(audioErrorText(failure, copy['zh-CN'], 'fallback')).toContain('麦克风')
    expect(audioErrorText(failure, copy.es, 'fallback')).toContain('micrófono')
    expect(audioErrorText(failure, copy['pt-BR'], 'fallback')).toContain('microfone')
    expect(audioErrorText(failure, copy.de, 'fallback')).toContain('Mikrofon')
    expect(audioErrorText(failure, copy.ja, 'fallback')).toContain('マイク')
    expect(audioErrorText(failure, copy.tr, 'fallback')).toContain('Mikrofon')
    expect(audioErrorText(failure, copy.th, 'fallback')).toContain('ไมโครโฟน')
    expect(audioErrorText(failure, copy.vi, 'fallback')).toContain('micrô')
    expect(audioErrorText(failure, copy.id, 'fallback')).toContain('mikrofon')
    expect(audioErrorText(failure, copy.fr, 'fallback')).toContain('microphone')
    expect(audioErrorText(failure, copy.it, 'fallback')).toContain('microfono')
    expect(audioErrorText(failure, copy.pl, 'fallback')).toContain('mikrofonu')
    expect(audioErrorText(failure, copy.ro, 'fallback')).toContain('microfonului')
    expect(audioErrorText(failure, copy.nl, 'fallback')).toContain('microfoon')
    expect(audioErrorText(failure, copy.ko, 'fallback')).toContain('마이크')
  })
})
