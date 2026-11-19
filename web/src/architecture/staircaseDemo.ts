import { thresholdToSeverity } from '../core/classify'
import { Staircase } from '../core/Staircase'
import { mulberry32 } from '../core/stimulus'

export interface DemoTrial {
  delta: number
  correct: boolean
  /** True when this answer turned the staircase around. */
  reversal: boolean
}

export interface StaircaseDemo {
  trials: DemoTrial[]
  threshold: number
  /** What the app would report for the M axis with this threshold. */
  severity: number
}

/**
 * Runs the app's real Staircase with a made-up observer whose true threshold is `trueThreshold`.
 * The observer is right with probability 0.25 + 0.75 * (1 - exp(-(delta / threshold)^2)), a common
 * psychometric curve for a four-choice task. Nothing here is a measurement of a person.
 */
export function runStaircaseDemo(trueThreshold: number, seed: number): StaircaseDemo {
  const rng = mulberry32(seed)
  const st = new Staircase()
  const trials: DemoTrial[] = []
  while (!st.done) {
    const delta = st.currentDelta
    const pCorrect = 0.25 + 0.75 * (1 - Math.exp(-Math.pow(delta / trueThreshold, 2)))
    const correct = rng.next() < pCorrect
    const before = st.reversals.length
    st.record(correct)
    trials.push({ delta, correct, reversal: st.reversals.length > before })
  }
  return { trials, threshold: st.threshold, severity: thresholdToSeverity(st.threshold, 'M') }
}
