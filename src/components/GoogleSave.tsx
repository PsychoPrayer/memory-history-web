import { useState } from 'react'
import { Modal } from './Modal'
import { PancitoSprite } from './PancitoGuide'
import { playSound } from '../lib/audio'
import { appleAvailable } from '../lib/appleAccount'
import {
  connectGoogle,
  disconnectGoogle,
  googleOffered,
  markGoogleOffered,
  reconnectGoogle,
  syncGoogleNow,
  useGoogle,
} from '../lib/googleDrive'
import { useLanguage, useT } from '../lib/i18n'

/** Google's "G" mark, as its sign-in branding asks for. */
function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export function GoogleButton({ onDone }: { onDone?: (connected: boolean) => void }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <>
      <button
        type="button"
        className="btn-secondary btn-google"
        disabled={busy}
        onClick={async () => {
          playSound('button')
          setBusy(true)
          setFailed(false)
          const result = await connectGoogle()
          setBusy(false)
          setFailed(result === 'failed')
          if (result === 'connected') onDone?.(true)
        }}
      >
        <GoogleMark />
        <span>{t('googleConnect')}</span>
      </button>
      {failed && (
        <p className="settings-help google-failed" role="alert">
          {t('googleFailed')}
        </p>
      )}
    </>
  )
}

/** Shown once on each device during the first-run steps. */
export function GoogleOffer({ onClose }: { onClose: () => void }) {
  const t = useT()
  const playGames = useGoogle().kind === 'playGames'
  const close = () => {
    markGoogleOffered()
    onClose()
  }

  return (
    <Modal open onClose={close}>
      <div className="pancito-meet">
        <PancitoSprite pose="happy" className="pancito-meet-sprite google-offer-sprite" />
        <h2 className="modal-title">{t('googleOfferTitle')}</h2>
        <p className="pancito-meet-body">{t(playGames ? 'googleOfferBodyPlay' : 'googleOfferBody')}</p>
        <GoogleButton onDone={close} />
        <p className="settings-help">{t(playGames ? 'googleOfferNotePlay' : 'googleOfferNote')}</p>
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

/** Pending once Google is set up here, if this device has not been asked yet. iPhone gets AppleOffer. */
export function useGoogleOffer(): [boolean, () => void] {
  const { kind, account } = useGoogle()
  const [closed, setClosed] = useState(googleOffered)
  return [Boolean(kind) && !appleAvailable() && !account && !closed, () => setClosed(true)]
}

function sinceText(language: 'es' | 'en', at: number, justNow: string): string {
  const minutes = Math.round((Date.now() - at) / 60000)
  if (minutes < 1) return justNow
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
  if (minutes < 60) return format.format(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours < 24) return format.format(-hours, 'hour')
  return format.format(-Math.round(hours / 24), 'day')
}

/** Settings section: connect, see the state of the copy, disconnect. */
export function GoogleSettings() {
  const t = useT()
  const language = useLanguage()
  const { kind, status, account } = useGoogle()

  if (!kind) return null

  return (
    <section className="settings-group">
      <h2>{t('googleTitle')}</h2>
      {!account ? (
        <>
          <p className="settings-help">{t(kind === 'playGames' ? 'googleHelpPlay' : 'googleHelp')}</p>
          <GoogleButton />
        </>
      ) : (
        <>
          <p className="settings-help google-account">
            <GoogleMark />
            <span>{t('googleConnectedAs', { name: account.email || account.name || 'Google Play' })}</span>
          </p>
          <p className="settings-help" role="status">
            {status === 'syncing'
              ? t('googleSyncing')
              : status === 'reconnect'
                ? t('googleReconnect')
                : status === 'error'
                  ? t('googleError')
                  : account.lastSync
                    ? t('googleSynced', { time: sinceText(language, account.lastSync, t('justNow')) })
                    : ''}
          </p>
          <div className="modal-actions">
            {status === 'reconnect' ? (
              <button
                type="button"
                className="btn-secondary btn-google"
                onClick={() => {
                  playSound('button')
                  void reconnectGoogle()
                }}
              >
                <GoogleMark />
                <span>{t('googleReconnectButton')}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                disabled={status === 'syncing'}
                onClick={() => {
                  playSound('button')
                  void syncGoogleNow()
                }}
              >
                {t('googleSyncNow')}
              </button>
            )}
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                playSound('button')
                void disconnectGoogle()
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
