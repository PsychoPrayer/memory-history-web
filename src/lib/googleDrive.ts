import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import { SocialLogin } from '@capgo/capacitor-social-login'
import { mergeSavedStates } from './mergeSave'
import { playGamesAvailable, playGamesCloud } from './playGames'
import { hydrateState, readState, registerSync, type SavedState } from './save'

/**
 * Optional copy of the save in the player's own Google account, with no
 * server of ours in between: the game talks to Google directly and it costs
 * nothing. One place per platform:
 *
 *   Android: Google Play Games (Saved Games), with the phone's account, once
 *            its Play Games project id is set (src/lib/playGames.ts).
 *   Web, iPhone (and Android without Play Games): the hidden app folder of
 *            the player's Google Drive (`appDataFolder`), which only this game
 *            can read and which does not show in the player's files.
 *
 * OAuth client IDs come from Google Cloud (docs/google.md). They are not
 * secret. While nothing is set up for a platform the feature stays hidden.
 */
const WEB_CLIENT_ID = ''
const IOS_CLIENT_ID = ''

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const FILE_NAME = 'memoryhistory-save.json'
const ACCOUNT_KEY = 'memoryhistory.google'
const PUSH_DELAY_MS = 4000
/** Google access tokens last an hour; renew a little earlier. */
const TOKEN_LIFETIME_MS = 50 * 60 * 1000

export type GoogleStatus =
  /** Not connected (or not configured on this platform). */
  | 'off'
  | 'syncing'
  | 'synced'
  /** Connected, but Google needs a tap to answer again (web after an hour). */
  | 'reconnect'
  | 'error'

export type GoogleKind = 'drive' | 'playGames'

interface Account {
  name: string
  email: string
  lastSync: number
}

interface GoogleState {
  /** Where the copy goes on this platform; null while unknown or not set up. */
  kind: GoogleKind | null
  status: GoogleStatus
  account: Account | null
}

/** One place in the player's Google account that can hold the save. */
export interface GoogleCloud {
  kind: GoogleKind
  /** When Google stops answering silently, a tap brings it back ("reconnect"). */
  needsTap: boolean
  /** Google's own sign-in. */
  connect(): Promise<{ name: string; email: string } | 'cancelled' | 'failed'>
  /** Ready to talk to Google without asking the player. */
  ready(): Promise<boolean>
  download(): Promise<SavedState | null>
  upload(state: SavedState): Promise<void>
  remove(): Promise<void>
  disconnect(): Promise<void>
}

function readAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY)
    return raw ? (JSON.parse(raw) as Account) : null
  } catch {
    return null
  }
}

function writeAccount(account: Account | null) {
  try {
    if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account))
    else localStorage.removeItem(ACCOUNT_KEY)
  } catch {
    /* storage blocked: the connection lasts this session only */
  }
}

let current: GoogleState = { kind: null, status: 'off', account: readAccount() }
const listeners = new Set<() => void>()

function setState(next: Partial<GoogleState>) {
  current = { ...current, ...next }
  if (next.account !== undefined) writeAccount(next.account)
  for (const listener of listeners) listener()
}

export function useGoogle(): GoogleState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
}

const platform = Capacitor.getPlatform()

/** True when Google Drive sign-in is set up for this platform. */
function driveConfigured(): boolean {
  if (platform === 'ios') return Boolean(IOS_CLIENT_ID && WEB_CLIENT_ID)
  return Boolean(WEB_CLIENT_ID)
}

let cloud: GoogleCloud | null = null

/* ---------- Drive (REST, appDataFolder) ---------- */

let initialized: Promise<void> | null = null

function initialize(): Promise<void> {
  initialized ??= SocialLogin.initialize({
    google: {
      webClientId: WEB_CLIENT_ID,
      ...(platform === 'ios' && { iOSClientId: IOS_CLIENT_ID, iOSServerClientId: WEB_CLIENT_ID }),
      ...(platform === 'web' && { redirectUrl: `${window.location.origin}/` }),
      mode: 'online',
    },
  })
  return initialized
}

let token: { value: string; at: number } | null = null

/** A valid access token without showing anything to the player, or null. */
async function silentToken(): Promise<string | null> {
  if (token && Date.now() - token.at < TOKEN_LIFETIME_MS) return token.value
  token = null
  try {
    await initialize()
    /* Native renews tokens with the saved sign-in; the web cannot without a tap. */
    if (platform !== 'web') await SocialLogin.refresh({ provider: 'google', options: { scopes: [DRIVE_SCOPE] } })
    const { accessToken } = await SocialLogin.getAuthorizationCode({ provider: 'google' })
    if (!accessToken) return null
    token = { value: accessToken, at: Date.now() }
    return accessToken
  } catch {
    return null
  }
}

class AuthError extends Error {}

async function drive(path: string, init: RequestInit & { upload?: boolean } = {}): Promise<Response> {
  const base = init.upload ? 'https://www.googleapis.com/upload/drive/v3' : 'https://www.googleapis.com/drive/v3'
  const response = await fetch(base + path, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token?.value ?? ''}` },
  })
  if (response.status === 401 || response.status === 403) {
    token = null
    throw new AuthError()
  }
  if (!response.ok && response.status !== 404) throw new Error(`Drive ${response.status}`)
  return response
}

let fileId: string | null = null

async function findFile(): Promise<string | null> {
  if (fileId) return fileId
  const query = encodeURIComponent(`name='${FILE_NAME}'`)
  const response = await drive(`/files?spaces=appDataFolder&q=${query}&fields=files(id)&pageSize=1`)
  const { files } = (await response.json()) as { files: { id: string }[] }
  fileId = files[0]?.id ?? null
  return fileId
}

async function download(): Promise<SavedState | null> {
  const id = await findFile()
  if (!id) return null
  const response = await drive(`/files/${id}?alt=media`)
  if (response.status === 404) {
    fileId = null
    return null
  }
  try {
    return (await response.json()) as SavedState
  } catch {
    return null
  }
}

async function upload(state: SavedState) {
  const body = JSON.stringify(state)
  const id = await findFile()
  if (id) {
    await drive(`/files/${id}?uploadType=media`, {
      method: 'PATCH',
      upload: true,
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    return
  }
  const form = new FormData()
  form.append(
    'metadata',
    new Blob([JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] })], { type: 'application/json' }),
  )
  form.append('file', new Blob([body], { type: 'application/json' }))
  const response = await drive('/files?uploadType=multipart&fields=id', { method: 'POST', upload: true, body: form })
  fileId = ((await response.json()) as { id: string }).id
}

async function removeFile() {
  const id = await findFile()
  if (id) await drive(`/files/${id}`, { method: 'DELETE' })
  fileId = null
}

const driveCloud: GoogleCloud = {
  kind: 'drive',
  /* The web cannot renew the hour-long token without a tap; native can. */
  needsTap: platform === 'web',
  async connect() {
    try {
      await initialize()
      const response = await SocialLogin.login({
        provider: 'google',
        options: { scopes: [DRIVE_SCOPE], ...(platform === 'web' && { prompt: 'select_account' }) },
      })
      const result = response.result as {
        accessToken?: { token: string } | null
        profile?: { name: string | null; email: string | null }
      }
      const accessToken = result.accessToken?.token
      if (!accessToken) return 'failed'
      token = { value: accessToken, at: Date.now() }
      fileId = null
      return { name: result.profile?.name ?? '', email: result.profile?.email ?? '' }
    } catch (error) {
      const code = (error as { code?: string }).code
      return code === 'USER_CANCELLED' ? 'cancelled' : 'failed'
    }
  },
  ready: async () => (await silentToken()) !== null,
  download,
  upload,
  remove: removeFile,
  async disconnect() {
    token = null
    fileId = null
    try {
      await initialize()
      await SocialLogin.logout({ provider: 'google' })
    } catch {
      /* already signed out */
    }
  },
}

/* ---------- Sync ---------- */

function sameProgress(a: SavedState, b: SavedState): boolean {
  return (
    JSON.stringify([a.settings, a.free, a.countries]) === JSON.stringify([b.settings, b.free, b.countries])
  )
}

let running: Promise<void> | null = null

/** Best of this device and the Google copy, kept on both sides. */
async function syncWith(ready: boolean): Promise<void> {
  if (!cloud || !current.account) return
  if (!ready) {
    setState({ status: cloud.needsTap ? 'reconnect' : 'error' })
    return
  }
  setState({ status: 'syncing' })
  try {
    const remote = await cloud.download()
    const local = readState()
    const merged = remote ? mergeSavedStates(local, remote) : local
    if (!sameProgress(merged, local)) hydrateState(merged)
    if (!remote || !sameProgress(merged, remote)) await cloud.upload(merged)
    if (current.account) setState({ status: 'synced', account: { ...current.account, lastSync: Date.now() } })
  } catch (error) {
    setState({ status: error instanceof AuthError && cloud.needsTap ? 'reconnect' : 'error' })
  }
}

/** Runs one sync at a time; a request made meanwhile runs once after it. */
function sync(isReady: () => Promise<boolean> = () => cloud?.ready() ?? Promise.resolve(false)): Promise<void> {
  const next = (running ?? Promise.resolve()).then(async () => syncWith(await isReady()))
  running = next.finally(() => {
    if (running === next) running = null
  })
  return next
}

/** Opens Google's sign-in and links the save to the player's Google account. */
export async function connectGoogle(): Promise<'connected' | 'cancelled' | 'failed'> {
  if (!cloud) return 'failed'
  const result = await cloud.connect()
  if (typeof result === 'string') return result
  setState({ account: { ...result, lastSync: 0 } })
  await sync(async () => true)
  return current.status === 'synced' ? 'connected' : 'failed'
}

/** A tap brings Google back (web: a fresh token after the hour runs out). */
export async function reconnectGoogle(): Promise<void> {
  const result = await connectGoogle()
  if (result !== 'connected' && current.account) setState({ status: 'reconnect' })
}

export function syncGoogleNow(): Promise<void> {
  return sync()
}

/** Stops copying to Google. The Google copy stays, ready for the next connection. */
export async function disconnectGoogle(): Promise<void> {
  setState({ status: 'off', account: null })
  await cloud?.disconnect()
}

/** Play Games on Android when it is set up; otherwise Drive, when it is. */
async function pickCloud(): Promise<GoogleCloud | null> {
  if (platform === 'android' && (await playGamesAvailable())) return playGamesCloud
  if (!driveConfigured()) return null
  void initialize().catch(() => undefined)
  return driveCloud
}

/** Call once from App. Keeps the Google copy up to date while connected. */
export function initGoogleDrive(): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const unregister = registerSync((state) => {
    if (!cloud || !current.account) return
    if (timer) clearTimeout(timer)
    if (!state) {
      /* "Erase all my data": the Google copy goes too. */
      const erasing = cloud
      void erasing
        .ready()
        .then((ready) => (ready ? erasing.remove() : undefined))
        .catch(() => undefined)
        .finally(() => void disconnectGoogle())
      return
    }
    timer = setTimeout(() => void sync(), PUSH_DELAY_MS)
  })

  void pickCloud().then((picked) => {
    if (stopped || !picked) return
    cloud = picked
    setState({ kind: picked.kind })
    if (current.account) void sync()
  })

  const onVisible = () => {
    if (document.visibilityState === 'visible' && cloud && current.account) void sync()
  }
  document.addEventListener('visibilitychange', onVisible)

  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
    unregister()
    document.removeEventListener('visibilitychange', onVisible)
  }
}

/* ---------- First-run offer ---------- */

const OFFER_KEY = 'memoryhistory.googleOffered'

/** The "keep your progress with Google" card shows once per device. */
export function googleOffered(): boolean {
  try {
    return Boolean(localStorage.getItem(OFFER_KEY))
  } catch {
    return true
  }
}

export function markGoogleOffered() {
  try {
    localStorage.setItem(OFFER_KEY, '1')
  } catch {
    /* ignore */
  }
}
