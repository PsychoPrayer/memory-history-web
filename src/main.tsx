import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { registerServiceWorker } from './lib/offline'

/* The Google sign-in popup (web) lands back here: the sign-in plugin hands
   the result to the game window and closes it, so the game does not start. */
const googlePopup = Boolean(window.opener) && /[#&?](access_token|error)=/.test(window.location.href)

if (googlePopup) {
  void import('@capgo/capacitor-social-login')
} else {
  registerServiceWorker()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
