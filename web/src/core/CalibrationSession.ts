import { CALIBRATION_CONFIG, type CalibrationConfig } from './calibrationConfig'
import { classifyThresholds, type CalibrationOutcome } from './classify'
import { Staircase } from './Staircase'
import { AXES, buildTrial, type Axis, type Rng, type Trial } from './stimulus'

/**
 * Runs the three staircases interleaved: each trial picks a random unfinished axis,
 * which randomises axis order and stops the observer adapting to one axis.
 */
export class CalibrationSession {
  private readonly staircases: Record<Axis, Staircase>
  private readonly rng: Rng
  private readonly config: CalibrationConfig
  private trial: Trial | null = null
  private answered = 0

  constructor(rng: Rng, config: CalibrationConfig = CALIBRATION_CONFIG) {
    this.rng = rng
    this.config = config
    this.staircases = { L: new Staircase(config), M: new Staircase(config), S: new Staircase(config) }
  }

  get done(): boolean {
    return AXES.every((a) => this.staircases[a].done)
  }

  get trialsAnswered(): number {
    return this.answered
  }

  /** The trial on screen. Stays the same until answer() is called. Null when finished. */
  currentTrial(): Trial | null {
    if (this.done) return null
    if (!this.trial) {
      const open = AXES.filter((a) => !this.staircases[a].done)
      const axis = open[Math.min(open.length - 1, Math.floor(this.rng.next() * open.length))]
      this.trial = buildTrial(axis, this.staircases[axis].currentDelta, this.rng, this.config)
    }
    return this.trial
  }

  /** Answer with the grid index (0..3) of the patch the person thinks is different. */
  answer(index: number): boolean {
    const trial = this.currentTrial()
    if (!trial) throw new Error('calibration is finished')
    const correct = index === trial.oddIndex
    this.staircases[trial.axis].record(correct)
    this.trial = null
    this.answered += 1
    return correct
  }

  /** 0..1, how far the slowest axis is toward its stopping rule. */
  progress(): number {
    const per = AXES.map((a) => {
      const s = this.staircases[a]
      return Math.min(1, Math.max(s.trialCount / this.config.maxTrials, s.reversals.length / this.config.maxReversals))
    })
    return per.reduce((x, y) => x + y, 0) / per.length
  }

  result(): CalibrationOutcome | null {
    if (!this.done) return null
    return classifyThresholds(
      { L: this.staircases.L.threshold, M: this.staircases.M.threshold, S: this.staircases.S.threshold },
      this.config,
    )
  }
}
