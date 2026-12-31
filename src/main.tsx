import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { buildId } from './pendo-build.ts'

// Boot Novus once with an anonymous visitor. The signed-in user is
// registered later with pendo.identify in the auth hook.
pendo.initialize({
  buildId,
  visitor: {
    id: '',
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
