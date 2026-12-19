import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { release } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

type PcmListener = (pcm: ArrayBuffer, sampleRateHz: number, level: number) => void
type FailureListener = (code: 'capture.systemAudioUnavailable') => void

/**
 * Streams audio-only Core Audio Tap output from the bundled Swift helper.
 * AudioTee emits signed 16-bit little-endian mono PCM at the requested rate.
 */
export class SystemAudioTap {
  private process: ChildProcess | undefined
  private remainder: Buffer<ArrayBufferLike> = Buffer.alloc(0)

  async start(sampleRateHz: number, onPcm: PcmListener, onFailure: FailureListener): Promise<void> {
    if (!supportsSystemAudioTap()) throw new Error('capture.systemAudioUnsupported')
    if (this.process && !this.process.killed) return
    const helperPath = audioTeeBinaryPath()
    if (!existsSync(helperPath)) throw new Error('capture.systemAudioUnavailable')

    await new Promise<void>((resolve, reject) => {
      const child = spawn(helperPath, ['--sample-rate', String(sampleRateHz), '--chunk-duration', '0.02'], { stdio: ['ignore', 'pipe', 'pipe'] })
      let started = false
      let stderr = ''
      const fail = (): void => {
        if (!started) reject(new Error('capture.systemAudioUnavailable'))
        else onFailure('capture.systemAudioUnavailable')
      }
      child.once('error', fail)
      child.once('exit', (code) => { if (code !== 0) fail() })
      child.stdout.on('data', (data: Buffer) => {
        const pcm = pcm16ToFloat32(Buffer.concat([this.remainder, data]))
        this.remainder = Buffer.from(pcm.remainder)
        if (pcm.samples.length === 0) return
        const stableSamples = new Float32Array(pcm.samples)
        onPcm(stableSamples.buffer, sampleRateHz, rms(stableSamples))
      })
      child.stderr.on('data', (data: Buffer) => {
        stderr += data.toString('utf8')
        const lines = stderr.split('\n')
        stderr = lines.pop() ?? ''
        for (const line of lines) {
          try {
            if ((JSON.parse(line) as { message_type?: string }).message_type === 'stream_start') {
              started = true
              this.process = child
              resolve()
            }
          } catch { /* AudioTee logs malformed diagnostics only to stderr. */ }
        }
      })
    })
  }

  async stop(): Promise<void> {
    const child = this.process
    this.process = undefined
    this.remainder = Buffer.alloc(0)
    if (!child || child.killed) return
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => { if (!child.killed) child.kill('SIGKILL') }, 5_000)
      child.once('exit', () => { clearTimeout(timeout); resolve() })
      child.kill('SIGTERM')
    })
  }
}

export function audioTeeBinaryPath(resourcesPath = process.resourcesPath, moduleUrl = import.meta.url): string {
  if (resourcesPath) return join(resourcesPath, 'app.asar.unpacked', 'node_modules', 'audiotee', 'bin', 'audiotee')
  return join(dirname(fileURLToPath(moduleUrl)), '..', '..', '..', 'node_modules', 'audiotee', 'bin', 'audiotee')
}

export function supportsSystemAudioTap(darwinRelease = release()): boolean {
  const [major = 0, minor = 0] = darwinRelease.split('.').map(Number)
  return major > 23 || major === 23 && minor >= 2
}

export function pcm16ToFloat32(input: Uint8Array): { samples: Float32Array; remainder: Uint8Array } {
  const completeByteLength = input.byteLength - input.byteLength % Int16Array.BYTES_PER_ELEMENT
  const stableBytes = new Uint8Array(completeByteLength)
  stableBytes.set(input.subarray(0, completeByteLength))
  const source = new Int16Array(stableBytes.buffer)
  const samples = new Float32Array(source.length)
  for (let index = 0; index < source.length; index += 1) samples[index] = source[index] < 0 ? source[index] / 0x8000 : source[index] / 0x7fff
  return { samples, remainder: input.subarray(completeByteLength) }
}

function rms(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
}
