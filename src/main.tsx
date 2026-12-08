import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/tokens.css'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const registerSw = () => {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href)
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) => active?.postMessage('warm-atlas'))
      .catch((error: unknown) => console.warn('Service worker registration failed', error))
  }
  if (document.readyState === 'complete') registerSw()
  else window.addEventListener('load', registerSw, { once: true })
}
