import { useState } from 'react'
import { Modal } from './Modal'
import { PancitoSprite } from './PancitoGuide'
import { GoogleButton } from './GoogleSave'
import { playSound } from '../lib/audio'
import {
  appleAvailable,
  appleOffered,
  connectApple,
  disconnectApple,
  markAppleOffered,
  useAppleConnected,
} from '../lib/appleAccount'
import { useGoogle } from '../lib/googleDrive'
import { useT } from '../lib/i18n'

/** Apple's logo, as its sign-in button guidelines ask for. */
function AppleMark() {
  return (
    <svg className="apple-mark" viewBox="0 0 814 1000" aria-hidden="true">
      <path
        fill="currentColor"
        d="M788 341c-6 4-108 62-108 190 0 149 131 201 135 203-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-76 0-104 41-166 41s-105-57-155-127C47 792 0 665 0 544 0 350 126 247 250 247c66 0 121 43 162 43 40 0 102-46 177-46 29 0 131 3 199 97zM555 159c31-37 53-88 53-139 0-7-1-14-2-20-51 2-111 34-147 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 9 1 14 1 45 0 103-31 135-71z"
      />
    </svg>
  )
}

function AppleButton({ onDone }: { onDone?: () => void }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <>
      <button
        type="button"
        className="btn-apple"
        disabled={busy}
        onClick={async () => {
          playSound('button')
          setBusy(true)
          setFailed(false)
          const result = await connectApple()
          setBusy(false)
          setFailed(result === 'failed')
          if (result === 'connected') onDone?.()
        }}
      >
        <AppleMark />
        <span>{t('appleConnect')}</span>
      </button>
      {failed && (
        <p className="settings-help google-failed" role="alert">
          {t('appleFailed')}
        </p>
      )}
    </>
  )
}

/** Shown once on iPhone and iPad during the first-run steps, instead of the Google card. */
export function AppleOffer({ onClose }: { onClose: () => void }) {
  const t = useT()
  const { kind } = useGoogle()
  const close = () => {
    markAppleOffered()
    onClose()
  }

  return (
    <Modal open onClose={close}>
      <div className="pancito-meet">
        <PancitoSprite pose="happy" className="pancito-meet-sprite google-offer-sprite" />
        <h2 className="modal-title">{t('appleOfferTitle')}</h2>
        <p className="pancito-meet-body">{t('appleOfferBody')}</p>
        <AppleButton onDone={close} />
        {kind && <GoogleButton onDone={close} />}
        <p className="settings-help">{t('appleNote')}</p>
        <button
          type="button"
          className="btn-link"
          onClick={() => {
            playSound('button')
            close()
          }}
        >
          {t('googleNotNow')}
        </button>
      </div>
    </Modal>
  )
}

export function useAppleOffer(): [boolean, () => void] {
  const connected = useAppleConnected()
  const [closed, setClosed] = useState(appleOffered)
  return [appleAvailable() && !connected && !closed, () => setClosed(true)]
}

/** Settings section: sign in with Apple, or sign out. */
export function AppleSettings() {
  const t = useT()
  const connected = useAppleConnected()

  if (!appleAvailable()) return null

  return (
    <section className="settings-group">
      <h2>{t('appleTitle')}</h2>
      {!connected ? (
        <>
          <p className="settings-help">{t('appleHelp')}</p>
          <AppleButton />
        </>
      ) : (
        <>
          <p className="settings-help google-account">
            <AppleMark />
            <span>{t('appleConnected')}</span>
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                playSound('button')
                void disconnectApple()
              }}
            >
              {t('googleDisconnect')}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
