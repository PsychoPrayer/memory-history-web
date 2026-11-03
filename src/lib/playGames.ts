import { registerPlugin } from '@capacitor/core'
import type { GoogleCloud } from './googleDrive'
import type { SavedState } from './save'

/** The Android app's own plugin (android/.../PlayGamesPlugin.java). */
interface PlayGamesNative {
  isAvailable(): Promise<{ available: boolean }>
  isAuthenticated(): Promise<{ signedIn: boolean; name?: string }>
  signIn(): Promise<{ signedIn: boolean; name?: string }>
  load(): Promise<{ data: string | null }>
  save(options: { data: string; description: string }): Promise<void>
  remove(): Promise<void>
}

const PlayGames = registerPlugin<PlayGamesNative>('PlayGames')

const SIGN_IN_TIMEOUT_MS = 60_000

/** True in the Android app once its Play Games project id is set (res/values/games.xml). */
export async function playGamesAvailable(): Promise<boolean> {
  try {
    return (await PlayGames.isAvailable()).available
  } catch {
    return false
  }
}

/** What Play Games shows for the save, e.g. "Memory History · 24 ★". */
function describe(state: SavedState): string {
  let stars = 0
  for (const country of Object.values(state.countries)) {
    for (const level of Object.values(country.levels)) stars += level.stars
  }
  return `Memory History · ${stars} ★`
}

/**
 * The save in the player's Google account through Google Play Games (Saved Games), on
 * Android. The phone's own account: no Drive permission and no email shared.
 */
export const playGamesCloud: GoogleCloud = {
  kind: 'playGames',
  needsTap: true,
  async connect() {
    try {
      /* Google may never answer (no network, its games module not downloaded): do not hang. */
      const timeout = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Play Games sign-in timed out')), SIGN_IN_TIMEOUT_MS)
      })
      const { signedIn, name } = await Promise.race([PlayGames.signIn(), timeout])
      /* A plain "not signed in" also covers a device with no account: tell the player. */
      return signedIn ? { name: name ?? '', email: '' } : 'failed'
    } catch {
      return 'failed'
    }
  },
  async ready() {
    try {
      return (await PlayGames.isAuthenticated()).signedIn
    } catch {
      return false
    }
  },
  async download() {
    const { data } = await PlayGames.load()
    if (!data) return null
    try {
      return JSON.parse(data) as SavedState
    } catch {
      /* Not a save we can read: as if there were none (this device's goes up over it). */
      return null
    }
  },
  async upload(state) {
    await PlayGames.save({ data: JSON.stringify(state), description: describe(state) })
  },
  remove: () => PlayGames.remove(),
  /* Play Games has no sign-out: the game just stops using it. */
  async disconnect() {},
}
