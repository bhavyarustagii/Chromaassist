import { CALIBRATION_CONFIG, type CalibrationConfig } from './calibrationConfig'

/**
 * 2-down 1-up adaptive staircase with multiplicative steps.
 * Converges near 70.7% correct. A "reversal" is a change of step direction;
 * the delta shown on the trial that caused it is recorded.
 */
export class Staircase {
  private delta: number
  private streak = 0
  private lastMove: 'down' | 'up' | null = null
  private trials = 0
  private readonly reversalDeltas: number[] = []
  private readonly config: CalibrationConfig

  constructor(config: CalibrationConfig = CALIBRATION_CONFIG) {
    this.config = config
    this.delta = config.startDelta
  }

  get currentDelta(): number {
    return this.delta
  }
  get trialCount(): number {
    return this.trials
  }
  get reversals(): readonly number[] {
    return this.reversalDeltas
  }
  get done(): boolean {
    return this.reversalDeltas.length >= this.config.maxReversals || this.trials >= this.config.maxTrials
  }

  record(correct: boolean): void {
    const c = this.config
    this.trials += 1
    if (correct) {
      this.streak += 1
      if (this.streak < c.downAfterCorrect) return
      this.streak = 0
      this.move('down', Math.max(c.minDelta, this.delta * c.stepFactor))
    } else {
      this.streak = 0
      this.move('up', Math.min(c.maxDelta, this.delta / c.stepFactor))
    }
  }

  private move(direction: 'down' | 'up', next: number): void {
    if (this.lastMove !== null && this.lastMove !== direction) this.reversalDeltas.push(this.delta)
    this.lastMove = direction
    this.delta = next
  }

  /** Mean of the last N reversal deltas; with no reversals yet, the current delta. */
  get threshold(): number {
    const r = this.reversalDeltas
    if (r.length === 0) return this.delta
    const last = r.slice(-this.config.thresholdReversals)
    return last.reduce((s, v) => s + v, 0) / last.length
  }
}
