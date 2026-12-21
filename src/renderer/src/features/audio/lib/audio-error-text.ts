import type { Copy } from '../../../lib/i18n'
import { AudioCaptureError, type AudioCaptureErrorCode } from './audio-capture-error'

const copyKey: Record<AudioCaptureErrorCode, keyof Pick<Copy,
  'audioErrorMicrophonePermissionDenied' | 'audioErrorMicrophoneTrackMissing' | 'audioErrorMicrophoneProcessingUnavailable' | 'audioErrorSystemAudioUnavailable' | 'audioErrorSystemAudioEnded'
>> = {
  microphonePermissionDenied: 'audioErrorMicrophonePermissionDenied',
  microphoneTrackMissing: 'audioErrorMicrophoneTrackMissing',
  microphoneProcessingUnavailable: 'audioErrorMicrophoneProcessingUnavailable',
  systemAudioUnavailable: 'audioErrorSystemAudioUnavailable',
  systemAudioEnded: 'audioErrorSystemAudioEnded'
}

/** Returns localized copy for expected capture failures and hides raw OS errors. */
export function audioErrorText(cause: unknown, copy: Copy, fallback: string): string {
  if (cause instanceof AudioCaptureError) return copy[copyKey[cause.code]]
  if (cause instanceof Error && cause.message === 'capture.systemAudioUnsupported') return copy.audioErrorSystemAudioUnsupported
  if (cause instanceof Error && cause.message === 'capture.systemAudioUnavailable') return copy.audioErrorSystemAudioUnavailable
  return fallback
}
