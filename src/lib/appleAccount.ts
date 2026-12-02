import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import { SocialLogin } from '@capgo/capacitor-social-login'
import { registerSync } from './save'

/**
 * Optional "Sign in with Apple" on iPhone and iPad. Apple gives no storage of
 * its own here: the save already lives in the player's iCloud (lib/icloud.ts).
 * No name or email is requested and nothing is exchanged with a server of ours,
 * so the game only remembers on this device that the player signed in.
 */
const CONNECTED_KEY = 'memoryhistory.apple'
const OFFER_KEY = 'memoryhistory.appleOffered'

const available = Capacitor.getPlatform() === 'ios'

function readFlag(key: string): boolean {
  try {
    return Boolean(localStorage.getItem(key))
  } catch {
    return false
  }
}

function writeFlag(key: string, on: boolean) {
  try {
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    /* storage blocked: it lasts this session only */
  }
}

let connected = readFlag(CONNECTED_KEY)
const listeners = new Set<() => void>()

function setConnected(next: boolean) {
  connected = next
  writeFlag(CONNECTED_KEY, next)
  for (const listener of listeners) listener()
}

export function useAppleConnected(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => connected,
  )
}

export function appleAvailable(): boolean {
  return available
}

let initialized: Promise<void> | null = null

function initialize(): Promise<void> {
  /* An empty redirect keeps the sign-in native, with no server involved. */
  initialized ??= SocialLogin.initialize({ apple: { redirectUrl: '' } })
  return initialized
}

/** Apple's own sign-in sheet. */
export async function connectApple(): Promise<'connected' | 'cancelled' | 'failed'> {
  try {
    await initialize()
    await SocialLogin.login({ provider: 'apple', options: { scopes: [] } })
    setConnected(true)
    return 'connected'
  } catch (error) {
    const message = String((error as { message?: string }).message ?? error).toLowerCase()
    return message.includes('cancel') || message.includes('1001') ? 'cancelled' : 'failed'
  }
}

/** Forgets the sign-in. The save stays in iCloud and on this device. */
export async function disconnectApple(): Promise<void> {
  setConnected(false)
  try {
    await initialize()
    await SocialLogin.logout({ provider: 'apple' })
  } catch {
    /* already signed out */
  }
}

/** Call once from App. "Erase all my data" signs out too. */
export function initAppleAccount(): () => void {
  if (!available) return () => undefined
  return registerSync((state) => {
    if (!state && connected) void disconnectApple()
  })
}

/* ---------- First-run offer ---------- */

export function appleOffered(): boolean {
  return readFlag(OFFER_KEY)
}

export function markAppleOffered() {
  writeFlag(OFFER_KEY, true)
}
