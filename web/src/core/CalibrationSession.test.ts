import { CalibrationSession } from './CalibrationSession'
import { CALIBRATION_CONFIG } from './calibrationConfig'
import { mulberry32, type Axis } from './stimulus'

/**
 * Simulated observer: Weibull psychometric function over 4AFC (guess rate 25%) whose 70.7%-correct
 * point (what a 2-down 1-up staircase converges to) is exactly `t`. Beta (slope) 3.5.
 */
function pCorrect(delta: number, t: number, beta = 3.5): number {
  const alpha = t / Math.pow(0.9396, 1 / beta) // chosen so p(t) = 0.25 + 0.75 * 0.609 = 0.707
  return 0.25 + 0.75 * (1 - Math.exp(-Math.pow(delta / alpha, beta)))
}

function runObserver(t: Record<Axis, number>, seed: number) {
  const session = new CalibrationSession(mulberry32(seed))
  const obs = mulberry32(seed + 10_000)
  while (!session.done) {
    const trial = session.currentTrial()!
    const ok = obs.next() < pCorrect(trial.delta, t[trial.axis])
    session.answer(ok ? trial.oddIndex : (trial.oddIndex + 1 + Math.floor(obs.next() * 3)) % 4)
  }
  return session
}

describe('CalibrationSession basics', () => {
  it('keeps the same trial until answered and finishes within the trial cap', () => {
    const s = new CalibrationSession(mulberry32(1))
    const t1 = s.currentTrial()
    expect(s.currentTrial()).toBe(t1)
    expect(s.result()).toBeNull()
    let n = 0
    while (!s.done) { s.answer(s.currentTrial()!.oddIndex); n++ }
    expect(n).toBeLessThanOrEqual(3 * CALIBRATION_CONFIG.maxTrials)
    expect(s.currentTrial()).toBeNull()
    expect(s.result()).not.toBeNull()
    expect(s.progress()).toBeCloseTo(1)
    expect(() => s.answer(0)).toThrow()
  })
  it('randomises axis order: trials use all three axes and the first axis varies with the seed', () => {
    const first = new Set<Axis>()
    for (let seed = 1; seed <= 30; seed++) first.add(new CalibrationSession(mulberry32(seed)).currentTrial()!.axis)
    expect(first.size).toBe(3)
    const s = new CalibrationSession(mulberry32(3))
    const axes = new Set<Axis>()
    for (let i = 0; i < 12; i++) { axes.add(s.currentTrial()!.axis); s.answer(s.currentTrial()!.oddIndex) }
    expect(axes.size).toBe(3)
  })
  it('is deterministic for a seed', () => {
    const a = new CalibrationSession(mulberry32(9)).currentTrial()
    const b = new CalibrationSession(mulberry32(9)).currentTrial()
    expect(a).toEqual(b)
  })
  it('counts a wrong index as incorrect', () => {
    const s = new CalibrationSession(mulberry32(2))
    const t = s.currentTrial()!
    expect(s.answer((t.oddIndex + 1) % 4)).toBe(false)
    expect(s.trialsAnswered).toBe(1)
  })
})

describe('staircase convergence with a simulated observer', () => {
  // Measured on 200 seeds x 3 axes during development: median ratio ~1.07, 5th-95th percentile ~0.8-1.3.
  // Tolerances below are looser than that so the test is stable.
  it.each([0.03, 0.06, 0.1, 0.2])('estimates a true threshold of %f within tolerance', (t) => {
    const ratios: number[] = []
    for (let seed = 1; seed <= 40; seed++) {
      const s = runObserver({ L: t, M: t, S: t }, seed)
      const r = s.result()!
      ;(['L', 'M', 'S'] as Axis[]).forEach((a) => ratios.push(r.axes[a].threshold / t))
    }
    ratios.sort((a, b) => a - b)
    const median = ratios[Math.floor(ratios.length / 2)]
    expect(median).toBeGreaterThan(0.85)
    expect(median).toBeLessThan(1.25)
    const within = ratios.filter((r) => r > 0.65 && r < 1.5).length / ratios.length
    expect(within).toBeGreaterThanOrEqual(0.9)
  })

  it('recovers different thresholds on different axes and classifies a deutan-like observer', () => {
    const N = CALIBRATION_CONFIG.normalThreshold
    let deutan = 0
    for (let seed = 1; seed <= 20; seed++) {
      const r = runObserver({ L: N.L, M: CALIBRATION_CONFIG.maxThreshold.M * 2, S: N.S }, seed).result()!
      if (r.status === 'ok' && r.type === 'deutan') deutan++
    }
    expect(deutan).toBeGreaterThanOrEqual(18)
  })

  it('classifies a normal-like observer as normal most of the time', () => {
    let normal = 0
    for (let seed = 1; seed <= 20; seed++) {
      const N = CALIBRATION_CONFIG.normalThreshold
      const r = runObserver({ L: N.L, M: N.M, S: N.S }, seed).result()!
      if (r.status === 'ok' && r.type === 'normal') normal++
    }
    // Staircase noise (~+-25%) can push a true-normal observer slightly above the cut-off sometimes.
    expect(normal).toBeGreaterThanOrEqual(14)
  })

  it('reports inconclusive for an observer who cannot see any axis', () => {
    const r = runObserver({ L: 5, M: 5, S: 5 }, 1).result()!
    expect(r.status).toBe('inconclusive')
  })
})
