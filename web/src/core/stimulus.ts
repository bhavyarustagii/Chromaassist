import { mulMatVec, linearToSrgb, type Mat3, type Rgb } from './Recolourer'
import { CALIBRATION_CONFIG, type CalibrationConfig } from './calibrationConfig'

export type Axis = 'L' | 'M' | 'S'
export const AXES: readonly Axis[] = ['L', 'M', 'S']

/** Injectable random source (0 <= next() < 1), so tests can be seeded. */
export interface Rng {
  next(): number
}

/** mulberry32: small seeded PRNG. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
  }
}

/** Linear sRGB -> CIE XYZ (D65), standard sRGB primaries. */
const LINEAR_RGB_TO_XYZ: Mat3 = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041]
/**
 * XYZ -> LMS, Hunt-Pointer-Estevez matrix normalised to D65. ASSUMPTION: this is the cone space
 * used for the stimuli; other LMS matrices (e.g. Stockman-Sharpe) would shift the axes slightly.
 */
const XYZ_TO_LMS: Mat3 = [0.4002, 0.7076, -0.0808, -0.2263, 1.1653, 0.0457, 0, 0, 0.9182]

export function mulMat(a: Mat3, b: Mat3): Mat3 {
  const out: number[] = []
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c])
    }
  }
  return out as unknown as Mat3
}

export function invert3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-12) throw new Error('matrix is singular')
  const k = 1 / det
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k]
}

export const RGB_TO_LMS: Mat3 = mulMat(XYZ_TO_LMS, LINEAR_RGB_TO_XYZ)
export const LMS_TO_RGB: Mat3 = invert3(RGB_TO_LMS)

const AXIS_INDEX: Record<Axis, number> = { L: 0, M: 1, S: 2 }

export interface Trial {
  axis: Axis
  delta: number
  /** 0..3, row-major in the 2x2 grid. */
  oddIndex: number
  /** Four sRGB colours (0..1) after luminance jitter and clamping. */
  patches: Rgb[]
  /** True if the odd patch had to be clamped to the sRGB gamut, which distorts the intended axis. */
  clipped: boolean
}

const outOfGamut = (rgb: readonly number[]): boolean => rgb.some((v) => v < -1e-9 || v > 1 + 1e-9)
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Linear RGB of a grey patch whose `axis` cone response changes by sign * delta (relative). */
export function stimulusLinearRgb(axis: Axis, delta: number, grey: number, sign = 1): [number, number, number] {
  const lms = mulMatVec(RGB_TO_LMS, [grey, grey, grey])
  lms[AXIS_INDEX[axis]] *= 1 + sign * delta
  return mulMatVec(LMS_TO_RGB, lms)
}

export function buildTrial(axis: Axis, delta: number, rng: Rng, config: CalibrationConfig = CALIBRATION_CONFIG): Trial {
  const g = config.baseLinearGrey
  const oddIndex = Math.min(3, Math.floor(rng.next() * 4))
  const odd = stimulusLinearRgb(axis, delta, g, config.axisSign[axis])
  let clipped = outOfGamut(odd)
  const patches: Rgb[] = []
  for (let i = 0; i < 4; i++) {
    const lin = i === oddIndex ? odd : [g, g, g]
    const jitter = 1 + (rng.next() * 2 - 1) * config.luminanceJitter
    const scaled = lin.map((v) => v * jitter)
    if (i === oddIndex && outOfGamut(scaled)) clipped = true
    patches.push(scaled.map((v) => linearToSrgb(clamp01(v))) as unknown as Rgb)
  }
  return { axis, delta, oddIndex, patches, clipped }
}
