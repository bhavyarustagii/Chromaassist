import { mulMatVec } from './Recolourer'
import { CALIBRATION_CONFIG } from './calibrationConfig'
import { LMS_TO_RGB, RGB_TO_LMS, buildTrial, invert3, mulberry32, mulMat, stimulusLinearRgb, type Axis } from './stimulus'
import { linearToSrgb } from './Recolourer'

const close = (a: readonly number[], b: readonly number[], d = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d))
const grey = CALIBRATION_CONFIG.baseLinearGrey

describe('colour space maths', () => {
  it('RGB_TO_LMS and LMS_TO_RGB are inverses', () => {
    const id = mulMat(RGB_TO_LMS, LMS_TO_RGB)
    close(id, [1, 0, 0, 0, 1, 0, 0, 0, 1])
    close(invert3([2, 0, 0, 0, 4, 0, 0, 0, 5]), [0.5, 0, 0, 0, 0.25, 0, 0, 0, 0.2])
  })
  it('throws for a singular matrix', () => {
    expect(() => invert3([1, 2, 3, 2, 4, 6, 0, 0, 1])).toThrow()
  })
  it('grey has equal-energy-like LMS and survives the round trip', () => {
    const lms = mulMatVec(RGB_TO_LMS, [grey, grey, grey])
    close(mulMatVec(LMS_TO_RGB, lms), [grey, grey, grey])
  })
})

describe('stimulusLinearRgb', () => {
  it.each(['L', 'M', 'S'] as Axis[])('changes only the %s cone response', (axis) => {
    const sign = CALIBRATION_CONFIG.axisSign[axis]
    const base = mulMatVec(RGB_TO_LMS, [grey, grey, grey])
    const odd = mulMatVec(RGB_TO_LMS, stimulusLinearRgb(axis, 0.1, grey, sign))
    const idx = { L: 0, M: 1, S: 2 }[axis]
    base.forEach((v, i) => {
      if (i === idx) expect(odd[i]).toBeCloseTo(v * (1 + sign * 0.1), 6)
      else expect(odd[i]).toBeCloseTo(v, 6)
    })
  })
})

describe('buildTrial', () => {
  it('returns four sRGB patches in 0..1 with the odd one in the grid', () => {
    const t = buildTrial('L', 0.1, mulberry32(1))
    expect(t.patches).toHaveLength(4)
    expect(t.oddIndex).toBeGreaterThanOrEqual(0)
    expect(t.oddIndex).toBeLessThanOrEqual(3)
    t.patches.flat().forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    })
  })
  it('does not flag clipping for moderate deltas on any axis, up to maxDelta', () => {
    for (const axis of ['L', 'M', 'S'] as Axis[]) {
      for (let seed = 1; seed < 30; seed++) {
        expect(buildTrial(axis, CALIBRATION_CONFIG.maxDelta, mulberry32(seed)).clipped).toBe(false)
      }
    }
  })
  it('flags clipping when the odd patch leaves the sRGB gamut', () => {
    expect(buildTrial('M', 0.9, mulberry32(3)).clipped).toBe(true)
    expect(buildTrial('L', 2, mulberry32(3)).clipped).toBe(true)
  })
  it('applies luminance jitter within +-15% to every patch (grey ones are visibly not identical)', () => {
    const t = buildTrial('S', 0.01, mulberry32(7))
    const lum = t.patches.map((p) => p[1])
    expect(new Set(lum.map((v) => v.toFixed(4))).size).toBeGreaterThan(1)
    const lo = linearToSrgb(grey * 0.85) - 0.02
    const hi = linearToSrgb(grey * 1.15) + 0.02
    t.patches.forEach((p, i) => {
      if (i === t.oddIndex) return
      p.forEach((v) => {
        expect(v).toBeGreaterThanOrEqual(lo)
        expect(v).toBeLessThanOrEqual(hi)
      })
    })
  })
  it('is reproducible for a given seed and uses all four odd positions over many trials', () => {
    const a = buildTrial('L', 0.1, mulberry32(42))
    const b = buildTrial('L', 0.1, mulberry32(42))
    expect(a).toEqual(b)
    const rng = mulberry32(5)
    const seen = new Set<number>()
    for (let i = 0; i < 100; i++) seen.add(buildTrial('M', 0.1, rng).oddIndex)
    expect(seen.size).toBe(4)
  })
})
