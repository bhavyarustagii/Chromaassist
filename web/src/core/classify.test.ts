import { CALIBRATION_CONFIG } from './calibrationConfig'
import { INCONCLUSIVE_MESSAGE, classifyThresholds, thresholdToSeverity } from './classify'

const C = CALIBRATION_CONFIG
const lo = C.normalThreshold.L
const hi = C.maxThreshold.L
const mid = (lo + hi) / 2
const T = (L: number, M: number, S: number) => ({ L, M, S })
// Per-axis helpers: a value at the normal / max / halfway point for each axis.
const N = C.normalThreshold
const X = C.maxThreshold
const H = { L: (N.L + X.L) / 2, M: (N.M + X.M) / 2, S: (N.S + X.S) / 2 }

describe('thresholdToSeverity', () => {
  it('maps normalThreshold to 0 and maxThreshold to 1, clamped, linear between', () => {
    expect(thresholdToSeverity(lo, 'L')).toBe(0)
    expect(thresholdToSeverity(lo / 2, 'L')).toBe(0)
    expect(thresholdToSeverity(hi, 'L')).toBe(1)
    expect(thresholdToSeverity(hi * 3, 'L')).toBe(1)
    expect(thresholdToSeverity(mid, 'L')).toBeCloseTo(0.5)
    expect(thresholdToSeverity(H.S, 'S')).toBeCloseTo(0.5)
  })
  it('treats the same threshold as milder on S than on L (S baseline is higher)', () => {
    expect(thresholdToSeverity(0.06, 'S')).toBe(0)
    expect(thresholdToSeverity(0.06, 'L')).toBeGreaterThan(0)
  })
})

describe('classifyThresholds', () => {
  it('normal when every axis is below the cut-off, with severity 0', () => {
    const r = classifyThresholds(T(N.L, N.M * 1.1, N.S))
    expect(r).toMatchObject({ status: 'ok', type: 'normal', severity: 0 })
  })
  it('protan when L is worst', () => {
    const r = classifyThresholds(T(X.L, N.M, N.S))
    expect(r).toMatchObject({ status: 'ok', type: 'protan', severity: 1 })
  })
  it('deutan when M is worst', () => {
    const r = classifyThresholds(T(N.L, H.M, N.S))
    expect(r).toMatchObject({ status: 'ok', type: 'deutan' })
    if (r.status === 'ok') expect(r.severity).toBeCloseTo(0.5)
  })
  it('a normal-vision observer with a typical (higher) S threshold is normal, not tritan', () => {
    const r = classifyThresholds(T(N.L, N.M, N.S * 1.2))
    expect(r).toMatchObject({ status: 'ok', type: 'normal' })
  })
  it('tritan only when S is clearly worst', () => {
    expect(classifyThresholds(T(N.L, N.M, X.S))).toMatchObject({ type: 'tritan' })
    // S barely above M: not clearly worst, so the larger of L/M wins
    const near = classifyThresholds(T(N.L, H.M, H.S + 0.001))
    expect(near).toMatchObject({ type: 'deutan' })
  })
  it('inconclusive when every axis hits the maximum', () => {
    const r = classifyThresholds(T(X.L, X.M * 2, X.S))
    expect(r).toMatchObject({ status: 'inconclusive', message: INCONCLUSIVE_MESSAGE })
    expect(INCONCLUSIVE_MESSAGE).toBe('Inconclusive: check display')
  })
  it('exposes per-axis thresholds and severities', () => {
    const r = classifyThresholds(T(N.L, H.M, X.S))
    expect(r.axes.M.threshold).toBe(H.M)
    expect(r.axes.S.severity).toBe(1)
  })
})
