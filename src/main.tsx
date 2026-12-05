import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppProviders } from './app/providers.tsx'

// LIFT-Demo: with VITE_DEMO=true every /api call is answered in the browser from src/mock/demo-data.json.
const demoBackend: Promise<unknown> = import.meta.env.VITE_DEMO === 'true'
  ? import('./mock/browser').then((m) => m.startDemoBackend())
  : Promise.resolve()

demoBackend.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders>
        <App />
      </AppProviders>
    </StrictMode>,
  )
})
