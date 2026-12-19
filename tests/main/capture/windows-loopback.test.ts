import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ spawn: vi.fn(), exists: vi.fn() }))
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }))
vi.mock('node:fs', () => ({ existsSync: mocks.exists }))
vi.mock('electron', () => ({ app: { isPackaged: true } }))
import { WindowsLoopback } from '../../../src/main/capture/windows-loopback'

class FakeChild extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  exitCode: number | null = null
  signalCode: NodeJS.Signals | null = null
  kill = vi.fn(() => { this.exitCode = 1; this.emit('exit', 1); return true })
  exit(code: number): void { this.exitCode = code; this.emit('exit', code) }
}

describe('Windows WASAPI helper integration', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.exists.mockReturnValue(true) })

  it('waits for readiness and forwards split PCM with the reported sample rate', async () => {
    const child = new FakeChild(); mocks.spawn.mockReturnValue(child)
    const pcm = vi.fn(); const failed = vi.fn(); const capture = new WindowsLoopback()
    const starting = capture.start(24000, pcm, failed)
    const bytes = Buffer.alloc(8); bytes.writeFloatLE(0.5, 0); bytes.writeFloatLE(-0.5, 4)
    child.stdout.write(bytes.subarray(0, 3))
    child.stderr.write('{"message_type":"stream_start","sample_rate":48000}\n')
    await starting
    child.stdout.write(bytes.subarray(3))
    expect(pcm).toHaveBeenCalledOnce()
    expect([...new Float32Array(pcm.mock.calls[0][0] as ArrayBuffer)]).toEqual([0.5, -0.5])
    expect(pcm.mock.calls[0][1]).toBe(48000)
    expect(pcm.mock.calls[0][2]).toBe(0.5)
    expect(failed).not.toHaveBeenCalled()
  })

  it('reports startup failure and an unexpected exit after startup', async () => {
    const first = new FakeChild(); mocks.spawn.mockReturnValueOnce(first)
    const capture = new WindowsLoopback(); const failed = vi.fn()
    const starting = capture.start(24000, vi.fn(), failed)
    first.exit(1)
    await expect(starting).rejects.toThrow('capture.systemAudioUnavailable')
    const second = new FakeChild(); mocks.spawn.mockReturnValueOnce(second)
    const retry = capture.start(24000, vi.fn(), failed)
    second.stderr.write('{"message_type":"stream_start","sample_rate":48000}\n')
    await retry
    second.exit(1)
    expect(failed).toHaveBeenCalledExactlyOnceWith('capture.systemAudioUnavailable')
  })

  it('requests graceful shutdown without reporting a capture error', async () => {
    const child = new FakeChild(); mocks.spawn.mockReturnValue(child)
    const capture = new WindowsLoopback(); const failed = vi.fn()
    const starting = capture.start(24000, vi.fn(), failed)
    child.stderr.write('{"message_type":"stream_start","sample_rate":48000}\n')
    await starting
    const stopping = capture.stop()
    expect(child.stdin.read()?.toString()).toBe('stop')
    child.exit(0)
    await stopping
    expect(failed).not.toHaveBeenCalled()
  })
})
