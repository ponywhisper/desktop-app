export type AudioCaptureErrorCode =
  | 'microphonePermissionDenied'
  | 'microphoneTrackMissing'
  | 'microphoneProcessingUnavailable'
  | 'systemAudioUnavailable'
  | 'systemAudioEnded'

/**
 * Stable capture failure codes. The UI maps these to the active interface
 * language; OS and browser error messages must never be shown verbatim.
 */
export class AudioCaptureError extends Error {
  constructor(readonly code: AudioCaptureErrorCode) {
    super(code)
    this.name = 'AudioCaptureError'
  }
}
