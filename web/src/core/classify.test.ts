import { CALIBRATION_CONFIG } from './calibrationConfig'
import { INCONCLUSIVE_MESSAGE, classifyThresholds, thresholdToSeverity } from './classify'

const C = CALIBRATION_CONFIG
const lo = C.normalThreshold
const hi = C.maxThreshold
const mid = (lo + hi) / 2

describe('thresholdToSeverity', () => {
  it('maps normalThreshold to 0 and maxThreshold to 1, clamped, linear between', () => {
    expect(thresholdToSeverity(lo)).toBe(0)
    expect(thresholdToSeverity(lo / 2)).toBe(0)
    expect(thresholdToSeverity(hi)).toBe(1)
    expect(thresholdToSeverity(hi * 3)).toBe(1)
    expect(thresholdToSeverity(mid)).toBeCloseTo(0.5)
  })
})

describe('classifyThresholds', () => {
  it('normal when every axis is below the cut-off, with severity 0', () => {
    const r = classifyThresholds({ L: lo, M: lo * 1.1, S: lo })
    expect(r).toMatchObject({ status: 'ok', type: 'normal', severity: 0 })
  })
  it('protan when L is worst', () => {
    const r = classifyThresholds({ L: hi, M: lo, S: lo })
    expect(r).toMatchObject({ status: 'ok', type: 'protan', severity: 1 })
  })
  it('deutan when M is worst', () => {
    const r = classifyThresholds({ L: lo, M: mid, S: lo })
    expect(r).toMatchObject({ status: 'ok', type: 'deutan' })
    if (r.status === 'ok') expect(r.severity).toBeCloseTo(0.5)
  })
  it('tritan only when S is clearly worst', () => {
    expect(classifyThresholds({ L: lo, M: lo, S: hi })).toMatchObject({ type: 'tritan' })
    // S barely above M: not clearly worst, so the larger of L/M wins
    const near = classifyThresholds({ L: lo, M: mid, S: mid + 0.001 })
    expect(near).toMatchObject({ type: 'deutan' })
  })
  it('inconclusive when every axis hits the maximum', () => {
    const r = classifyThresholds({ L: hi, M: hi * 2, S: hi })
    expect(r).toMatchObject({ status: 'inconclusive', message: INCONCLUSIVE_MESSAGE })
    expect(INCONCLUSIVE_MESSAGE).toBe('Inconclusive: check display')
  })
  it('exposes per-axis thresholds and severities', () => {
    const r = classifyThresholds({ L: lo, M: mid, S: hi })
    expect(r.axes.M.threshold).toBe(mid)
    expect(r.axes.S.severity).toBe(1)
  })
})
