export type Rgb255 = readonly [number, number, number]

function median(values: number[]): number {
  values.sort((a, b) => a - b)
  const n = values.length
  const mid = n >> 1
  return n % 2 === 1 ? values[mid] : Math.round((values[mid - 1] + values[mid]) / 2)
}

/** Per-channel median of RGBA pixel data (alpha ignored). Returns null for empty data. */
export function medianRgb(data: ArrayLike<number>): Rgb255 | null {
  const pixels = Math.floor(data.length / 4)
  if (pixels === 0) return null
  const r: number[] = []
  const g: number[] = []
  const b: number[] = []
  for (let i = 0; i < pixels; i++) {
    r.push(data[i * 4])
    g.push(data[i * 4 + 1])
    b.push(data[i * 4 + 2])
  }
  return [median(r), median(g), median(b)]
}

/**
 * Tells a caller when a value has stayed the same for `stableMs`. update() returns the most recent
 * value that was stable (or null before the first one), so a display keeps showing the last stable value
 * while a new candidate settles.
 */
export class StabilityTracker<T> {
  private candidate: T | null = null
  private since = 0
  private stable: T | null = null
  private readonly stableMs: number

  constructor(stableMs: number) {
    this.stableMs = stableMs
  }

  update(value: T, now: number): T | null {
    if (this.candidate === null || value !== this.candidate) {
      this.candidate = value
      this.since = now
    }
    if (now - this.since >= this.stableMs) this.stable = this.candidate
    return this.stable
  }

  reset(): void {
    this.candidate = null
    this.stable = null
    this.since = 0
  }
}
