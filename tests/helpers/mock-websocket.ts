type Listener = (...args: any[]) => void

export const sockets: MockWebSocket[] = []

export class MockWebSocket {
  static readonly OPEN = 1
  static readonly CLOSED = 3
  readyState = MockWebSocket.OPEN
  readonly sent: unknown[] = []
  private readonly listeners = new Map<string, Listener[]>()

  constructor(readonly url: URL | string, readonly options?: unknown) { sockets.push(this) }
  on(event: string, listener: Listener): this { this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]); return this }
  removeListener(event: string, listener: Listener): this { this.listeners.set(event, (this.listeners.get(event) ?? []).filter((candidate) => candidate !== listener)); return this }
  send(value: unknown): void { this.sent.push(value) }
  close(): void { this.readyState = MockWebSocket.CLOSED; this.emit('close') }
  terminate(): void { this.close() }
  emit(event: string, ...args: unknown[]): void { for (const listener of this.listeners.get(event) ?? []) listener(...args) }
  open(): void { this.readyState = MockWebSocket.OPEN; this.emit('open') }
}
