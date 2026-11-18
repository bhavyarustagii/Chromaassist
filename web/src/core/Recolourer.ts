/**
 * Recolouring maths for colour vision deficiency (CVD). Pure TS, no React, no DOM.
 * All matrix maths happens in LINEAR RGB; inputs/outputs of applyToRgb are sRGB 0..1.
 *
 * Source of the simulation matrices: Machado, Oliveira & Fernandes (2009),
 * "A Physiologically-based Model for Simulation of Color Vision Deficiency",
 * IEEE TVCG 15(6). The severity-1.0 values below were typed from the widely
 * republished tables, NOT checked against the paper's PDF in this session.
 * Sanity checks in the tests: every row sums to ~1 (white is preserved).
 * Verify them against the paper before you cite them in your report.
 */

export type CvdType = 'protan' | 'deutan' | 'tritan' | 'normal'
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number]
export type Rgb = readonly [number, number, number]

export interface CvdProfile {
  type: CvdType
  /** 0..1, how strong the deficiency is. 0 means normal vision. */
  severity: number
  /** 0..1 (not clamped here), how much of the lost difference is shifted back. */
  strength: number
}

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const ZERO: Mat3 = [0, 0, 0, 0, 0, 0, 0, 0, 0]

/** Machado et al. (2009), severity 1.0, linear RGB, row-major. */
const MACHADO_FULL: Record<Exclude<CvdType, 'normal'>, Mat3> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
}

/**
 * Shift applied to the lost difference e = lin - Sim*lin (rows = output R,G,B).
 * protan/deutan: the common daltonization shift, red-channel loss goes into G and B.
 */
const SHIFT_RED_GREEN: Mat3 = [0, 0, 0, 0.7, 1, 0, 0.7, 0, 1]
/**
 * tritan: ASSUMPTION (no standard source used). Tritan loses blue-yellow
 * information, mostly carried by the blue channel, so we push the blue-channel
 * difference into red and green. The 0.7 gain mirrors the red-green shift and
 * is untuned.
 */
const SHIFT_TRITAN: Mat3 = [1, 0, 0.7, 0, 1, 0.7, 0, 0, 0]

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

export function mulMatVec(m: Mat3, v: Rgb): [number, number, number] {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ]
}

export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

/**
 * 3x3 simulation matrix in linear RGB. Severity 0..1 is interpolated linearly
 * from identity to the severity-1.0 matrix. APPROXIMATION: the paper tabulates
 * matrices per severity step; linear interpolation from identity is a common
 * shortcut and is not identical to those tables.
 */
export function simulationMatrix(type: CvdType, severity: number): Mat3 {
  const s = clamp01(severity)
  if (type === 'normal' || s === 0) return IDENTITY
  const full = MACHADO_FULL[type]
  return full.map((v, i) => IDENTITY[i] + s * (v - IDENTITY[i])) as unknown as Mat3
}

export function shiftMatrix(type: CvdType): Mat3 {
  if (type === 'tritan') return SHIFT_TRITAN
  if (type === 'normal') return ZERO
  return SHIFT_RED_GREEN
}

/** corrected = clamp(lin + strength * Shift * (lin - Sim * lin)) */
export function correctionFn(lin: Rgb, sim: Mat3, shift: Mat3, strength: number): [number, number, number] {
  const s = mulMatVec(sim, lin)
  const e: Rgb = [lin[0] - s[0], lin[1] - s[1], lin[2] - s[2]]
  const d = mulMatVec(shift, e)
  return [clamp01(lin[0] + strength * d[0]), clamp01(lin[1] + strength * d[1]), clamp01(lin[2] + strength * d[2])]
}

export interface ShaderParams {
  sim: Mat3
  shift: Mat3
  strength: number
}

/** The values the GPU shader needs for a profile. severity 0 or 'normal' gives identity behaviour. */
export function shaderParams(profile: CvdProfile): ShaderParams {
  const sim = simulationMatrix(profile.type, profile.severity)
  const isIdentity = sim === IDENTITY
  return { sim, shift: shiftMatrix(profile.type), strength: isIdentity ? 0 : profile.strength }
}

export type Side = 'original' | 'corrected'

/**
 * CPU reference of the exact fragment-shader maths. rgb is sRGB 0..1.
 * side 'original' = untouched pixels, 'corrected' = after correctionFn.
 * If simulateView is true, the result is then passed through the simulation
 * matrix (what a viewer with that deficiency would see).
 */
export function applyToRgb(rgb: Rgb, profile: CvdProfile, side: Side = 'corrected', simulateView = false): [number, number, number] {
  const { sim, shift, strength } = shaderParams(profile)
  const lin: Rgb = [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])]
  let out: [number, number, number] = side === 'original' ? [lin[0], lin[1], lin[2]] : correctionFn(lin, sim, shift, strength)
  if (simulateView) {
    const s = mulMatVec(sim, out)
    out = [clamp01(s[0]), clamp01(s[1]), clamp01(s[2])]
  }
  return [linearToSrgb(out[0]), linearToSrgb(out[1]), linearToSrgb(out[2])]
}

/** Small stateful wrapper so the rest of the app can hold "the current recolourer". */
export class Recolourer {
  private profile: CvdProfile

  constructor(profile: CvdProfile) {
    this.profile = profile
  }

  setProfile(profile: CvdProfile): void {
    this.profile = profile
  }

  getProfile(): CvdProfile {
    return this.profile
  }

  params(): ShaderParams {
    return shaderParams(this.profile)
  }

  apply(rgb: Rgb, side: Side = 'corrected', simulateView = false): [number, number, number] {
    return applyToRgb(rgb, this.profile, side, simulateView)
  }
}
