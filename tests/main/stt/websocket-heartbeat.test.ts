import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type WebSocket from 'ws'
import { HEARTBEAT_INTERVAL_MS, HEARTBEAT_TIMEOUT_MS, startWebSocketHeartbeat } from '../../../src/main/stt/websocket-heartbeat'

function socket(): WebSocket {
  return Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    ping: vi.fn()
  }) as unknown as WebSocket
}

describe('WebSocket heartbeat', () => {
  afterEach(() => vi.useRealTimers())

  it('pings an active socket and terminates its reconnect path after a missing pong', () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const connection = socket()
    const onTimeout = vi.fn()
    const stop = startWebSocketHeartbeat(connection, onTimeout)

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS)
    expect(connection.ping).toHaveBeenCalledTimes(1)
    expect(onTimeout).not.toHaveBeenCalled()

    vi.advanceTimersByTime(HEARTBEAT_TIMEOUT_MS - HEARTBEAT_INTERVAL_MS)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    stop()
  })

  it('keeps a socket alive when it receives pong frames', () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    const connection = socket()
    const onTimeout = vi.fn()
    const stop = startWebSocketHeartbeat(connection, onTimeout)

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS)
    connection.emit('pong')
    vi.advanceTimersByTime(HEARTBEAT_TIMEOUT_MS - HEARTBEAT_INTERVAL_MS)
    expect(onTimeout).not.toHaveBeenCalled()
    stop()
  })
})
