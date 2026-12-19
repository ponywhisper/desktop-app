import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { DemoApp } from './app/DemoApp'
import { PonyWhisperProvider } from './platform/PonyWhisperProvider'
import './styles.css'

const isBrowserDemo = !window.ponyWhisper && window.location.pathname === '/demo'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PonyWhisperProvider>
      {isBrowserDemo ? <DemoApp /> : <App />}
    </PonyWhisperProvider>
  </StrictMode>
)
