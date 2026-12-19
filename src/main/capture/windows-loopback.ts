import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app } from 'electron'

export function windowsLoopbackPath(resourcesPath = app.isPackaged ? process.resourcesPath : undefined, moduleUrl = import.meta.url): string {
  return resourcesPath ? join(resourcesPath, 'windows-loopback.exe') : join(dirname(fileURLToPath(moduleUrl)), '..', '..', 'build', 'windows-loopback.exe')
}

export class WindowsLoopback {
  private child: ChildProcessWithoutNullStreams | undefined
  private stopping = false
  private remainder: Buffer<ArrayBufferLike> = Buffer.alloc(0)

  async start(_requestedRate: number, onPcm: (pcm: ArrayBuffer, rate: number, level: number) => void, onFailure: (code: 'capture.systemAudioUnavailable') => void): Promise<void> {
    if (this.child) return
    const executable = windowsLoopbackPath()
    if (!existsSync(executable)) throw new Error('capture.systemAudioUnavailable')
    this.stopping = false
    await new Promise<void>((resolve, reject) => {
      const child = spawn(executable, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
      this.child = child
      let started = false, settled = false, stderr = '', rate = 0
      let failureReported = false
      const fail = (): void => {
        if (failureReported) return
        failureReported = true
        if (this.child === child) this.child = undefined
        if (this.stopping) {
          if (!settled) { settled = true; reject(new Error('capture.systemAudioUnavailable')) }
          return
        }
        if (!settled) { settled = true; reject(new Error('capture.systemAudioUnavailable')) }
        else if (started) onFailure('capture.systemAudioUnavailable')
      }
      child.once('error', fail)
      child.once('exit', fail)
      child.stdin.on('error', () => {})
      child.stderr.on('data', (data: Buffer) => {
        stderr += data.toString('utf8')
        const lines = stderr.split('\n'); stderr = lines.pop() ?? ''
        for (const line of lines) {
          try {
            const msg = JSON.parse(line) as { message_type?: string; sample_rate?: number }
            if (msg.message_type === 'stream_start' && Number.isInteger(msg.sample_rate) && (msg.sample_rate ?? 0) > 0 && !settled) {
              rate = msg.sample_rate!; started = true; settled = true; resolve()
            }
          } catch { /* Diagnostics are never shown directly to the user. */ }
        }
      })
      child.stdout.on('data', (data: Buffer) => {
        if (!started) { this.remainder = Buffer.concat([this.remainder, data]); return }
        const bytes = Buffer.concat([this.remainder, data])
        const length = bytes.length - bytes.length % 4
        this.remainder = Buffer.from(bytes.subarray(length))
        if (!length) return
        const samples = new Float32Array(length / 4)
        let sum = 0
        for (let i = 0; i < samples.length; i++) { samples[i] = bytes.readFloatLE(i * 4); sum += samples[i] * samples[i] }
        onPcm(samples.buffer, rate, Math.sqrt(sum / samples.length))
      })
    })
  }

  async stop(): Promise<void> {
    const child = this.child
    if (!child) return
    this.stopping = true
    this.remainder = Buffer.alloc(0)
    await new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) { resolve(); return }
      const timeout = setTimeout(() => child.kill(), 3000)
      child.once('exit', () => { clearTimeout(timeout); resolve() })
      child.stdin.end('stop')
    })
    if (this.child === child) this.child = undefined
    this.stopping = false
  }
}
