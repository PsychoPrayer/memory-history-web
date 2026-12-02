import { readState } from './save'

export type Track = 'intro' | 'game'

export type SoundEffect =
  | 'card'
  | 'button'
  | 'transition'
  | 'victory'
  | 'defeat'
  | 'section'
  | 'match'
  | 'miss'
  | 'star'
  | 'urgency'
  | 'clasp'
  | 'page'

const MUSIC: Record<Track, string> = {
  intro: '/audio/MusicaLogin.mp3',
  game: '/audio/MusicaJuegoVenezuela.mp3',
}

const FILES: Partial<Record<SoundEffect, string>> = {
  card: '/audio/Carta.mp3',
  section: '/audio/EndVictory.mp3',
  page: '/audio/Paper.mp3',
}

/** Skip leading silence baked into the Unity MP3 exports. */
const FILE_START_OFFSET: Partial<Record<SoundEffect, number>> = {
  card: 0.02,
}

let context: AudioContext | null = null
let enabled = false
let musicGain: GainNode | null = null
let effectsGain: GainNode | null = null

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!context) {
    const Constructor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!Constructor) return null
    context = new Constructor()
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

/**
 * iOS ignores HTMLAudioElement.volume. Music and effects go through these
 * gain nodes so the sliders actually change loudness.
 */
function buses(): { music: GainNode; effects: GainNode } | null {
  const ctx = audioContext()
  if (!ctx) return null
  if (!musicGain) {
    musicGain = ctx.createGain()
    musicGain.connect(ctx.destination)
  }
  if (!effectsGain) {
    effectsGain = ctx.createGain()
    effectsGain.connect(ctx.destination)
  }
  return { music: musicGain, effects: effectsGain }
}

function applyMusicLevel() {
  const bus = buses()
  if (!bus) return
  const level = isMuted() ? 0 : appliedMusicVolume()
  bus.music.gain.setValueAtTime(level, bus.music.context.currentTime)
}

function whenRunning(run: () => void) {
  const ctx = audioContext()
  if (!ctx || ctx.state === 'running') {
    run()
    return
  }
  void ctx.resume().then(run)
}

function applyEffectsLevel() {
  const bus = buses()
  if (!bus) return
  const level = isMuted() ? 0 : Math.max(0, Math.min(1, effectsVolume()))
  bus.effects.gain.setValueAtTime(level, bus.effects.context.currentTime)
}

export function unlockAudio() {
  if (enabled) return
  enabled = true
  buses()
  if (pendingTrack) {
    const track = pendingTrack
    pendingTrack = null
    playMusic(track)
  }
}

function musicVolume() {
  const settings = readState().settings
  if (settings.muted) return 0
  return settings.musicVolume
}

function effectsVolume() {
  const settings = readState().settings
  if (settings.muted) return 0
  return settings.effectsVolume
}

export function isMuted() {
  return Boolean(readState().settings.muted)
}

/** Call after toggling `settings.muted` so looping music updates immediately. */
export function syncMuteToMusic(forcedMuted?: boolean) {
  applyMusicLevel()
  applyEffectsLevel()
  if (!musicElement) return
  const muted = forcedMuted ?? isMuted()
  if (muted || appliedMusicVolume() <= 0) {
    musicElement.pause()
    return
  }
  if (musicElement.paused && enabled) {
    void musicElement.play().catch(() => {
      /* autoplay blocked until next gesture */
    })
  }
}

let musicElement: HTMLAudioElement | null = null
let currentSource: string | null = null
let pendingTrack: Track | null = null
let matchDim = 1

function appliedMusicVolume() {
  return Math.min(1, Math.max(0, musicVolume() * 0.85 * matchDim))
}

function stopElement(element: HTMLAudioElement | null) {
  if (!element) return
  element.pause()
  element.loop = false
  element.src = ''
  element.load()
}

export function playMusic(track: Track) {
  if (typeof Audio === 'undefined') return
  if (!enabled) {
    pendingTrack = track
    return
  }
  const source = MUSIC[track]
  if (currentSource === source && musicElement) {
    applyMusicLevel()
    if (isMuted() || appliedMusicVolume() <= 0) {
      musicElement.pause()
      return
    }
    if (!musicElement.paused) return
    void musicElement.play().catch(() => {
      pendingTrack = track
    })
    return
  }

  stopMusic()
  whenRunning(() => {
    const element = new Audio(source)
    element.loop = true
    element.volume = 1
    const ctx = audioContext()
    const bus = buses()
    if (ctx && bus) {
      const node = ctx.createMediaElementSource(element)
      node.connect(bus.music)
    }
    musicElement = element
    currentSource = source
    applyMusicLevel()

    if (isMuted() || appliedMusicVolume() <= 0) return

    void element.play().catch(() => {
      pendingTrack = track
    })
  })
}

export function dimMusicInMatch(active: boolean) {
  matchDim = active ? 0.5 : 1
  applyMusicLevel()
  if (!musicElement) return
  if (isMuted() || appliedMusicVolume() <= 0) musicElement.pause()
}

export function stopMusic() {
  stopElement(musicElement)
  musicElement = null
  currentSource = null
}

export function setMusicVolume(value: number) {
  applyMusicLevel()
  if (!musicElement || !enabled) return
  if (isMuted() || value <= 0) {
    musicElement.pause()
    return
  }
  if (musicElement.paused) {
    void musicElement.play().catch(() => {
      /* autoplay blocked until the next tap */
    })
  }
}

/** Effects slider. Updates the bus immediately so the next sound matches. */
export function setEffectsVolume() {
  applyEffectsLevel()
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => stopMusic())
}

interface Tone {
  from: number
  to?: number
  duration: number
  type?: OscillatorType
  volume?: number
  delay?: number
}

function tone({ from, to, duration, type = 'sine', volume = 1, delay = 0 }: Tone) {
  const ctx = audioContext()
  if (!ctx) return

  const start = ctx.currentTime + delay
  const end = start + duration

  const oscillator = ctx.createOscillator()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, start)
  if (to !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), end)

  const gain = ctx.createGain()
  const peak = Math.max(0.0001, volume * 0.28)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  const bus = buses()
  oscillator.connect(gain).connect(bus ? bus.effects : ctx.destination)
  oscillator.start(start)
  oscillator.stop(end + 0.02)
}

function noiseBurst(volume = 1) {
  const ctx = audioContext()
  if (!ctx) return

  const duration = 0.18
  const samples = Math.floor(ctx.sampleRate * duration)
  const buffer = ctx.createBuffer(1, samples, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < samples; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / samples) ** 3
  }

  const source = ctx.createBufferSource()
  source.buffer = buffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 900

  const gain = ctx.createGain()
  gain.gain.value = volume * 0.4

  const bus = buses()
  source.connect(filter).connect(gain).connect(bus ? bus.effects : ctx.destination)
  source.start()
}

const SYNTHESIZED: Partial<Record<SoundEffect, () => void>> = {
  /** Same family as menu navigation — Web Audio, no MP3 decode lag. */
  button: () => {
    tone({ from: 520, to: 780, duration: 0.09, type: 'sine', volume: 0.45 })
    tone({ from: 780, to: 520, duration: 0.1, type: 'triangle', volume: 0.25, delay: 0.04 })
  },
  transition: () => {
    tone({ from: 520, to: 780, duration: 0.09, type: 'sine', volume: 0.45 })
    tone({ from: 780, to: 520, duration: 0.1, type: 'triangle', volume: 0.25, delay: 0.04 })
  },
  victory: () => {
    tone({ from: 523.25, duration: 0.12, type: 'triangle', volume: 0.85 })
    tone({ from: 659.25, duration: 0.12, type: 'triangle', volume: 0.8, delay: 0.1 })
    tone({ from: 783.99, duration: 0.22, type: 'triangle', volume: 0.9, delay: 0.2 })
  },
  defeat: () => {
    tone({ from: 392, to: 294, duration: 0.22, type: 'sine', volume: 0.7 })
    tone({ from: 294, to: 220, duration: 0.28, type: 'sine', volume: 0.55, delay: 0.14 })
  },
  match: () => {
    tone({ from: 660, duration: 0.1, type: 'triangle', volume: 0.8 })
    tone({ from: 990, duration: 0.16, type: 'triangle', volume: 0.7, delay: 0.07 })
  },
  miss: () => {
    noiseBurst(0.9)
    tone({ from: 200, to: 120, duration: 0.2, type: 'sine', volume: 0.6 })
  },
  star: () => {
    tone({ from: 1320, duration: 0.28, type: 'sine', volume: 0.9 })
    tone({ from: 1980, duration: 0.22, type: 'sine', volume: 0.35, delay: 0.03 })
  },
  /** Brass buckle snapping open: two metal ticks over a soft thud. */
  clasp: () => {
    tone({ from: 2600, to: 1900, duration: 0.04, type: 'square', volume: 0.35 })
    tone({ from: 3400, to: 2800, duration: 0.05, type: 'triangle', volume: 0.45, delay: 0.06 })
    tone({ from: 180, to: 90, duration: 0.16, type: 'sine', volume: 0.7, delay: 0.05 })
    noiseBurst(0.5)
  },
  urgency: () => {
    tone({ from: 880, duration: 0.07, type: 'square', volume: 0.35 })
  },
}

function playFileEffect(effect: SoundEffect, path: string) {
  whenRunning(() => {
    const ctx = audioContext()
    const bus = buses()
    if (!ctx || !bus) return
    applyEffectsLevel()

    const element = new Audio(path)
    element.volume = 1
    element.preload = 'auto'
    const source = ctx.createMediaElementSource(element)
    source.connect(bus.effects)

    const offset = FILE_START_OFFSET[effect] ?? 0
    const start = () => {
      if (offset > 0 && Number.isFinite(element.duration) && element.duration > offset) {
        element.currentTime = offset
      }
      void element.play().catch(() => {
        source.disconnect()
      })
    }
    if (element.readyState >= 1) start()
    else element.addEventListener('loadedmetadata', start, { once: true })
    element.addEventListener('ended', () => source.disconnect(), { once: true })
  })
}

export function playSound(effect: SoundEffect) {
  if (!enabled) return
  if (isMuted() || effectsVolume() <= 0) return
  applyEffectsLevel()

  const file = FILES[effect]
  if (file) {
    playFileEffect(effect, file)
    return
  }
  SYNTHESIZED[effect]?.()
}

export function playStarSound(count: number) {
  if (!enabled || isMuted() || effectsVolume() <= 0) return
  applyEffectsLevel()
  for (let i = 0; i < count; i += 1) {
    if (!audioContext()) return
    tone({
      from: 1046 * (1 + i * 0.26),
      duration: 0.3,
      type: 'sine',
      volume: 0.9,
      delay: 0.18 * i,
    })
  }
}
