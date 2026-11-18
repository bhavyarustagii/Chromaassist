import { CALIBRATION_CONFIG } from './calibrationConfig'
import { Staircase } from './Staircase'

const C = CALIBRATION_CONFIG

describe('Staircase (2-down 1-up)', () => {
  it('starts at startDelta and needs two correct answers to step down', () => {
    const s = new Staircase()
    expect(s.currentDelta).toBe(C.startDelta)
    s.record(true)
    expect(s.currentDelta).toBe(C.startDelta)
    s.record(true)
    expect(s.currentDelta).toBeCloseTo(C.startDelta * C.stepFactor)
  })
  it('steps up after one wrong answer and records a reversal when direction changes', () => {
    const s = new Staircase()
    s.record(true); s.record(true) // down
    const afterDown = s.currentDelta
    s.record(false) // up: reversal at afterDown
    expect(s.reversals).toEqual([afterDown])
    expect(s.currentDelta).toBeCloseTo(afterDown / C.stepFactor)
  })
  it('a wrong answer resets the correct streak', () => {
    const s = new Staircase()
    s.record(true); s.record(false); s.record(true)
    expect(s.currentDelta).toBeGreaterThanOrEqual(C.startDelta) // never stepped down
  })
  it('stays within [minDelta, maxDelta]', () => {
    const lo = new Staircase()
    for (let i = 0; i < 200; i++) lo.record(true)
    expect(lo.currentDelta).toBeCloseTo(C.minDelta)
    const hi = new Staircase()
    for (let i = 0; i < 200; i++) hi.record(false)
    expect(hi.currentDelta).toBeCloseTo(C.maxDelta)
  })
  it('stops after maxReversals', () => {
    const s = new Staircase()
    let guard = 0
    while (!s.done && guard++ < 100) {
      // alternate 2 correct, 1 wrong -> reversal on every cycle
      s.record(true); s.record(true); if (!s.done) s.record(false)
    }
    expect(s.reversals.length).toBe(C.maxReversals)
    expect(s.trialCount).toBeLessThanOrEqual(C.maxTrials)
  })
  it('stops after maxTrials even with no reversals', () => {
    const s = new Staircase()
    for (let i = 0; i < C.maxTrials; i++) s.record(false)
    expect(s.done).toBe(true)
    expect(s.reversals.length).toBe(0)
    expect(s.threshold).toBeCloseTo(C.maxDelta)
  })
  it('threshold is the mean of the last four reversal deltas', () => {
    const s = new Staircase()
    let guard = 0
    while (!s.done && guard++ < 100) { s.record(true); s.record(true); if (!s.done) s.record(false) }
    const last4 = s.reversals.slice(-4)
    expect(s.threshold).toBeCloseTo(last4.reduce((a, b) => a + b, 0) / 4)
  })
})
