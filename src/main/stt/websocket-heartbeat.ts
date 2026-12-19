import type WebSocket from 'ws'

export const HEARTBEAT_INTERVAL_MS = 5_000
export const HEARTBEAT_TIMEOUT_MS = 10_000

/** Detects a dead network route even when TCP has not emitted a close event. */
export function startWebSocketHeartbeat(socket: WebSocket, onTimeout: () => void): () => void {
  let lastPongAt = Date.now()
  const onPong = (): void => { lastPongAt = Date.now() }
  socket.on('pong', onPong)
  const timer = setInterval(() => {
    if (socket.readyState !== socket.OPEN) return
    if (Date.now() - lastPongAt >= HEARTBEAT_TIMEOUT_MS) {
      onTimeout()
      return
    }
    socket.ping()
  }, HEARTBEAT_INTERVAL_MS)
  return () => { clearInterval(timer); socket.removeListener('pong', onPong) }
}
