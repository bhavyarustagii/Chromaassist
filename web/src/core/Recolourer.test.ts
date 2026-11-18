import {
  IDENTITY, Recolourer, applyToRgb, correctionFn, linearToSrgb, mulMatVec,
  shaderParams, shiftMatrix, simulationMatrix, srgbToLinear,
  type CvdProfile, type CvdType, type Mat3, type Rgb,
} from './Recolourer'
import { toggleOriginal } from './splitToggle'

const TYPES: CvdType[] = ['protan', 'deutan', 'tritan']
const SAMPLES: Rgb[] = [
  [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0.5, 0.2, 0.8],
  [0.9, 0.1, 0.1], [0.1, 0.6, 0.2], [0.2, 0.2, 0.2], [1, 1, 1], [0, 0, 0],
]
const profile = (type: CvdType, severity: number, strength = 1): CvdProfile => ({ type, severity, strength })
const close = (a: readonly number[], b: readonly number[], d = 5) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d))

describe('simulationMatrix', () => {
  it('is identity at severity 0 and for type normal', () => {
    for (const t of TYPES) expect(simulationMatrix(t, 0)).toEqual(IDENTITY)
    expect(simulationMatrix('normal', 1)).toEqual(IDENTITY)
  })
  it('rows of the full matrices sum to ~1 (guards against typos, white preserved)', () => {
    for (const t of TYPES) {
      const m = simulationMatrix(t, 1)
      for (let r = 0; r < 3; r++) expect(m[r * 3] + m[r * 3 + 1] + m[r * 3 + 2]).toBeCloseTo(1, 4)
    }
  })
  it('protan, deutan and tritan matrices all differ', () => {
    const [p, d, t] = TYPES.map((x) => simulationMatrix(x, 1).join(','))
    expect(new Set([p, d, t]).size).toBe(3)
  })
  it('interpolates linearly from identity', () => {
    const full = simulationMatrix('deutan', 1)
    const half = simulationMatrix('deutan', 0.5)
    close(half, full.map((v, i) => (IDENTITY[i] + v) / 2))
  })
  it('clamps out-of-range severity', () => {
    expect(simulationMatrix('protan', 5)).toEqual(simulationMatrix('protan', 1))
    expect(simulationMatrix('protan', -1)).toEqual(IDENTITY)
  })
})

describe('applyToRgb', () => {
  it('is identity at severity 0 and for type normal, for any strength', () => {
    for (const c of SAMPLES) {
      close(applyToRgb(c, profile('deutan', 0, 1)), c)
      close(applyToRgb(c, profile('normal', 1, 1)), c)
    }
  })
  it('keeps results clamped to 0..1, even with extreme strength and simulate view', () => {
    for (const t of TYPES) for (const c of SAMPLES) for (const sim of [false, true]) {
      for (const v of applyToRgb(c, profile(t, 1, 5), 'corrected', sim)) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
    }
  })
  it('white stays near white and black stays black', () => {
    for (const t of TYPES) {
      close(applyToRgb([1, 1, 1], profile(t, 1, 1)), [1, 1, 1], 3)
      close(applyToRgb([0, 0, 0], profile(t, 1, 1)), [0, 0, 0], 5)
    }
  })
  it('original side is untouched unless simulate view is on', () => {
    for (const c of SAMPLES) close(applyToRgb(c, profile('deutan', 1), 'original'), c)
  })
  it('matches independent matrix maths on sample colours', () => {
    for (const t of TYPES) for (const c of SAMPLES) {
      const p = profile(t, 0.8, 0.6)
      const lin: Rgb = [srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2])]
      const sim = simulationMatrix(t, 0.8)
      const simmed = mulMatVec(sim, lin)
      const e = [lin[0] - simmed[0], lin[1] - simmed[1], lin[2] - simmed[2]] as unknown as Rgb
      const shifted = mulMatVec(shiftMatrix(t), e)
      const corrected = lin.map((v, i) => Math.min(1, Math.max(0, v + 0.6 * shifted[i]))) as unknown as Rgb
      const expected = corrected.map(linearToSrgb)
      close(applyToRgb(c, p), expected)
      // simulate view: both sides pass through the simulation afterwards
      const viewed = mulMatVec(sim, corrected).map((v) => linearToSrgb(Math.min(1, Math.max(0, v))))
      close(applyToRgb(c, p, 'corrected', true), viewed)
      const viewedOrig = mulMatVec(sim, lin).map((v) => linearToSrgb(Math.min(1, Math.max(0, v))))
      close(applyToRgb(c, p, 'original', true), viewedOrig)
    }
  })
  it('simulating pure red under deutan severity 1 uses the first column of the matrix', () => {
    const out = applyToRgb([1, 0, 0], profile('deutan', 1), 'original', true)
    close(out, [linearToSrgb(0.367322), linearToSrgb(0.280085), 0])
  })
  it('correction changes a red/green colour for a deutan profile', () => {
    const before = applyToRgb([0.8, 0.3, 0.2], profile('deutan', 1, 1), 'original')
    const after = applyToRgb([0.8, 0.3, 0.2], profile('deutan', 1, 1), 'corrected')
    expect(Math.abs(before[1] - after[1]) + Math.abs(before[2] - after[2])).toBeGreaterThan(0.01)
  })
})

describe('shaderParams / correctionFn / Recolourer', () => {
  it('uses zero strength for identity profiles', () => {
    expect(shaderParams(profile('normal', 1, 1)).strength).toBe(0)
    expect(shaderParams(profile('deutan', 0, 1)).strength).toBe(0)
    expect(shaderParams(profile('deutan', 0.5, 0.7)).strength).toBe(0.7)
  })
  it('correctionFn with identity sim returns the input', () => {
    const lin: Rgb = [0.2, 0.4, 0.6]
    const m: Mat3 = IDENTITY
    close(correctionFn(lin, m, shiftMatrix('deutan'), 1), lin)
  })
  it('Recolourer delegates to the pure functions', () => {
    const r = new Recolourer(profile('protan', 1))
    close(r.apply([0.7, 0.2, 0.2]), applyToRgb([0.7, 0.2, 0.2], profile('protan', 1)))
    r.setProfile(profile('normal', 0))
    close(r.apply([0.7, 0.2, 0.2]), [0.7, 0.2, 0.2])
  })
})

describe('toggleOriginal', () => {
  it('goes to all-original and back to the previous split', () => {
    const a = toggleOriginal({ split: 0.4, previous: 0.5 })
    expect(a).toEqual({ split: 1, previous: 0.4 })
    expect(toggleOriginal(a)).toEqual({ split: 0.4, previous: 1 })
  })
  it('falls back to all-corrected if there is no useful previous split', () => {
    expect(toggleOriginal({ split: 1, previous: 1 }).split).toBe(0)
  })
})
