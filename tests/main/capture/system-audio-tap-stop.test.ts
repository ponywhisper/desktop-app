import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ spawn: vi.fn(), exists: vi.fn() }))
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }))
vi.mock('node:fs', () => ({ existsSync: mocks.exists }))
vi.mock('node:os', () => ({ release: () => '24.0.0' }))
import { SystemAudioTap } from '../../../src/main/capture/system-audio-tap'

class FakeChild extends EventEmitter {
  stdout = new PassThrough()
  stderr = new PassThrough()
  killed = false
  exitCode: number | null = null
  signalCode: NodeJS.Signals | null = null
  exitOnKill = true
  kill = vi.fn((signal: NodeJS.Signals) => {
    this.killed = true
    if (signal === 'SIGKILL' && this.exitOnKill) { this.signalCode = signal; this.emit('exit', null, signal) }
    return true
  })
}

async function startedChild() {
  const child = new FakeChild()
  mocks.spawn.mockReturnValue(child)
  const failed = vi.fn()
  const tap = new SystemAudioTap()
  const starting = tap.start(48_000, vi.fn(), failed)
  child.stderr.write('{"message_type":"stream_start"}\n')
  await starting
  return { tap, child, failed }
}

describe('Core Audio Tap shutdown', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); mocks.exists.mockReturnValue(true) })
  afterEach(() => vi.useRealTimers())

  it('sends SIGKILL if SIGTERM was sent but the helper did not exit', async () => {
    const { tap, child, failed } = await startedChild()
    const stopping = tap.stop()
    expect(child.kill).toHaveBeenCalledWith('SIGTERM')
    expect(child.killed).toBe(true)
    await vi.advanceTimersByTimeAsync(5_000)
    await stopping
    expect(child.kill).toHaveBeenCalledWith('SIGKILL')
    expect(failed).not.toHaveBeenCalled()
  })

  it('does not wait for an exit event that has already occurred', async () => {
    const { tap, child, failed } = await startedChild()
    child.exitCode = 0
    child.emit('exit', 0, null)
    await expect(tap.stop()).resolves.toBeUndefined()
    expect(child.kill).not.toHaveBeenCalled()
    expect(failed).toHaveBeenCalledOnce()
  })

  it('reports failure instead of hanging if the process never exits', async () => {
    const { tap, child } = await startedChild()
    child.exitOnKill = false
    const rejected = expect(tap.stop()).rejects.toThrow('capture.systemAudioUnavailable')
    await vi.advanceTimersByTimeAsync(8_000)
    await rejected
    expect(child.kill).toHaveBeenCalledWith('SIGKILL')
  })
})
