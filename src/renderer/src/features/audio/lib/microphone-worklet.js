const FRAME_SIZE = 1_024

/** Runs off the renderer UI thread and transfers buffered mono Float32 PCM. */
class PonyWhisperMicrophoneProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(FRAME_SIZE)
    this.offset = 0
  }

  process(inputs) {
    const channels = inputs[0]
    if (!channels?.length) return true
    const frameLength = channels[0].length
    for (let index = 0; index < frameLength; index += 1) {
      let sample = 0
      for (const channel of channels) sample += channel[index] / channels.length
      this.frame[this.offset] = sample
      this.offset += 1
      if (this.offset === FRAME_SIZE) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer])
        this.frame = new Float32Array(FRAME_SIZE)
        this.offset = 0
      }
    }
    return true
  }
}

registerProcessor('ponywhisper-microphone', PonyWhisperMicrophoneProcessor)
