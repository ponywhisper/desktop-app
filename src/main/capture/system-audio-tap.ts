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
  private readonly intentionalStops = new WeakSet<ChildProcess>()
  private stopPromise: Promise<void> | undefined

  async start(sampleRateHz: number, onPcm: PcmListener, onFailure: FailureListener): Promise<void> {
    if (!supportsSystemAudioTap()) throw new Error('capture.systemAudioUnsupported')
    if (this.stopPromise) await this.stopPromise
    if (this.process && this.process.exitCode === null && this.process.signalCode === null) return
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
      child.once('error', () => { if (!this.intentionalStops.has(child)) fail() })
      child.once('exit', () => {
        if (this.process === child) this.process = undefined
        if (!this.intentionalStops.has(child)) fail()
      })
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
    if (this.stopPromise) return this.stopPromise
    const child = this.process
    this.remainder = Buffer.alloc(0)
    if (!child) return
    if (child.exitCode !== null || child.signalCode !== null) { this.process = undefined; return }
    this.intentionalStops.add(child)
    const stopping = new Promise<void>((resolve, reject) => {
      let finished = false
      const settle = (error?: Error): void => {
        if (finished) return
        finished = true
        clearTimeout(forceTimer)
        clearTimeout(deadlineTimer)
        child.removeListener('exit', onExit)
        if (error) reject(error)
        else resolve()
      }
      const onExit = (): void => settle()
      // ChildProcess.killed only says a signal was sent; it does not mean the
      // process exited. Rosetta can leave the helper alive after SIGTERM.
      const forceTimer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) {
          try { child.kill('SIGKILL') } catch { /* The deadline reports failure. */ }
        } else settle()
      }, 5_000)
      const deadlineTimer = setTimeout(() => settle(new Error('capture.systemAudioUnavailable')), 8_000)
      child.once('exit', onExit)
      if (child.exitCode !== null || child.signalCode !== null) settle()
      else {
        try { child.kill('SIGTERM') } catch { /* Try SIGKILL when the grace period expires. */ }
      }
    })
    this.stopPromise = stopping
    try { await stopping } finally { this.stopPromise = undefined }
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
