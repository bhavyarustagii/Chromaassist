import { StabilityTracker } from '../core/sampling'

export interface SpeechOutput {
  /** False when the browser has no speech synthesis. */
  readonly supported: boolean
  /** True once unlock() has run from a user gesture. */
  readonly unlocked: boolean
  readonly muted: boolean
  /** Call from a click or key press. Speech never starts before this. */
  unlock(): void
  speak(text: string): void
  setMuted(muted: boolean): void
  cancel(): void
}

/** Test double: records what would have been spoken. */
export class FakeSpeechOutput implements SpeechOutput {
  readonly supported: boolean
  unlocked = false
  muted = false
  readonly spoken: string[] = []

  constructor(supported = true) {
    this.supported = supported
  }
  unlock(): void {
    if (this.supported) this.unlocked = true
  }
  speak(text: string): void {
    if (this.supported && this.unlocked && !this.muted) this.spoken.push(text)
  }
  setMuted(muted: boolean): void {
    this.muted = muted
  }
  cancel(): void {
    /* nothing queued in the fake */
  }
}

export interface SynthLike {
  speak(u: SpeechSynthesisUtterance): void
  cancel(): void
  getVoices(): SpeechSynthesisVoice[]
  addEventListener(type: 'voiceschanged', listener: () => void): void
}

/** Real implementation on top of the Web Speech API. */
export class SpeechSynthesisOutput implements SpeechOutput {
  readonly supported: boolean
  unlocked = false
  muted = false
  private readonly synth: SynthLike | null
  private readonly createUtterance: (text: string) => SpeechSynthesisUtterance
  private voices: SpeechSynthesisVoice[] = []
  private readonly lang: string

  constructor(
    synth: SynthLike | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null,
    createUtterance: (text: string) => SpeechSynthesisUtterance = (t) => new SpeechSynthesisUtterance(t),
    lang: string = typeof navigator !== 'undefined' ? navigator.language : 'en',
  ) {
    this.synth = synth
    this.createUtterance = createUtterance
    this.lang = lang
    this.supported = synth !== null && (typeof SpeechSynthesisUtterance !== 'undefined' || createUtterance !== undefined)
    if (synth) {
      this.refreshVoices()
      // Voices load asynchronously in Chrome: the list is empty until this event fires.
      synth.addEventListener('voiceschanged', () => this.refreshVoices())
    }
  }

  private refreshVoices(): void {
    this.voices = this.synth?.getVoices() ?? []
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    if (this.voices.length === 0) this.refreshVoices()
    const prefix = this.lang.slice(0, 2).toLowerCase()
    const matches = this.voices.filter((v) => v.lang.toLowerCase().startsWith(prefix))
    return matches.find((v) => v.localService) ?? matches[0] ?? null
  }

  unlock(): void {
    if (!this.supported || !this.synth) return
    this.unlocked = true
    try {
      // A silent utterance inside the gesture unlocks audio on browsers that require it.
      const u = this.createUtterance('')
      u.volume = 0
      this.synth.speak(u)
    } catch {
      /* unlocking is best effort */
    }
  }

  speak(text: string): void {
    if (!this.supported || !this.synth || !this.unlocked || this.muted) return
    try {
      this.synth.cancel()
      const u = this.createUtterance(text)
      const voice = this.pickVoice()
      if (voice) {
        u.voice = voice
        u.lang = voice.lang
      } else {
        u.lang = this.lang
      }
      this.synth.speak(u)
    } catch {
      /* speech failing must never break the camera view */
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (muted) this.cancel()
  }

  cancel(): void {
    try {
      this.synth?.cancel()
    } catch {
      /* ignore */
    }
  }
}

/**
 * Decides when to speak: only after the colour name has been stable for `stableMs`, and only if it
 * differs from the last name spoken. Muted or locked output never counts as "spoken".
 */
export class SpeechAnnouncer {
  private readonly output: SpeechOutput
  private readonly tracker: StabilityTracker<string>
  private lastSpoken: string | null = null

  constructor(output: SpeechOutput, stableMs = 600) {
    this.output = output
    this.tracker = new StabilityTracker<string>(stableMs)
  }

  /** Returns true if it spoke on this update. */
  update(name: string, now: number): boolean {
    const stable = this.tracker.update(name, now)
    if (stable !== name || name === this.lastSpoken) return false
    if (!this.output.supported || !this.output.unlocked || this.output.muted) return false
    this.output.speak(name)
    this.lastSpoken = name
    return true
  }

  reset(): void {
    this.tracker.reset()
    this.lastSpoken = null
  }
}
