/** Rolling-average FPS over a sliding time window. Pure, no DOM. */
export class FpsMeter {
  private samples: number[] = []
  private readonly windowMs: number

  constructor(windowMs = 1000) {
    this.windowMs = windowMs
  }

  /** Record a frame at time `now` (ms). */
  tick(now: number): void {
    this.samples.push(now)
    while (this.samples.length > 1 && now - this.samples[0] > this.windowMs) this.samples.shift()
  }

  get value(): number {
    const n = this.samples.length
    if (n < 2) return 0
    const span = this.samples[n - 1] - this.samples[0]
    return span > 0 ? ((n - 1) * 1000) / span : 0
  }

  reset(): void {
    this.samples = []
  }
}
