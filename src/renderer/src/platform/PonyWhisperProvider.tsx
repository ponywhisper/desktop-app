import { createContext, type ReactElement, type ReactNode, useContext, useMemo } from 'react'
import { createBrowserClient } from './browser-client'
import { createElectronClient } from './electron-client'
import type { PonyWhisperClient } from './PonyWhisperClient'

const PonyWhisperContext = createContext<PonyWhisperClient | null>(null)

export function PonyWhisperProvider({ children }: { children: ReactNode }): ReactElement {
  const client = useMemo(() => window.ponyWhisper ? createElectronClient() : createBrowserClient(), [])
  return <PonyWhisperClientProvider client={client}>{children}</PonyWhisperClientProvider>
}

/** Allows deterministic host adapters in renderer integration tests. */
export function PonyWhisperClientProvider({ client, children }: { client: PonyWhisperClient; children: ReactNode }): ReactElement {
  return <PonyWhisperContext.Provider value={client}>{children}</PonyWhisperContext.Provider>
}

export function usePonyWhisperClient(): PonyWhisperClient {
  const client = useContext(PonyWhisperContext)
  if (!client) throw new Error('PonyWhisperProvider is missing.')
  return client
}
