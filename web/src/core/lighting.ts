import type { Rgb255 } from './sampling'

/** Display-only lighting adjustment, applied in linear light. Keep in sync with light() in render/shaders.ts. */
export interface Lighting {
  /** Brightness in photographic stops: 0 = unchanged, +1 doubles the light, -1 halves it. */
  exposure: number
  /** Contrast around mid-grey: 1 = unchanged, above 1 steeper, below 1 flatter. */
  contrast: number
}

export const NEUTRAL_LIGHTING: Lighting = { exposure: 0, contrast: 1 }

export const LIGHTING_LIMITS = {
  exposure: { min: -2, max: 2, step: 0.05 },
  contrast: { min: 0.6, max: 1.6, step: 0.05 },
} as const

/** Linear-light value that contrast pivots around (photographic mid-grey). */
export const MID_GREY_LINEAR = 0.18
/** Auto mode tries to bring the average scene brightness to this linear value. */
export const AUTO_TARGET_LINEAR = 0.18
/** How far each auto step moves toward the target (0..1). Smaller is calmer. */
export const AUTO_SMOOTHING = 0.3
const EPS = 1e-6

export function isNeutral(l: Lighting): boolean {
  return l.exposure === 0 && l.contrast === 1
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x
}

export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

/** One linear-light channel (0..1) through exposure then contrast. */
export function adjustLinear(x: number, l: Lighting): number {
  const lit = Math.max(x * Math.pow(2, l.exposure), EPS)
  return clamp(Math.pow(lit / MID_GREY_LINEAR, l.contrast) * MID_GREY_LINEAR, 0, 1)
}

/** Adjusts an sRGB colour (0..255 per channel) the same way the shader adjusts the picture. */
export function adjustRgb255(rgb: Rgb255, l: Lighting): Rgb255 {
  if (isNeutral(l)) return rgb
  const f = (v: number) => Math.round(clamp(linearToSrgb(adjustLinear(srgbToLinear(v / 255), l)), 0, 1) * 255)
  return [f(rgb[0]), f(rgb[1]), f(rgb[2])]
}

/** Mean Rec. 709 luminance, in linear light, of RGBA pixel data (alpha ignored). 0 for empty data. */
export function meanLinearLuma(data: ArrayLike<number>): number {
  const pixels = Math.floor(data.length / 4)
  if (pixels === 0) return 0
  let sum = 0
  for (let i = 0; i < pixels; i++) {
    const r = srgbToLinear(data[i * 4] / 255)
    const g = srgbToLinear(data[i * 4 + 1] / 255)
    const b = srgbToLinear(data[i * 4 + 2] / 255)
    sum += 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  return sum / pixels
}

/** Exposure (stops) that would bring a scene of this mean brightness to the target, within the slider range. */
export function autoExposureStops(meanLinear: number): number {
  const { min, max } = LIGHTING_LIMITS.exposure
  if (meanLinear <= EPS) return max
  return clamp(Math.log2(AUTO_TARGET_LINEAR / meanLinear), min, max)
}

/** Moves `current` part of the way to `target`, so auto exposure does not flicker. */
export function smoothExposure(current: number, target: number, alpha = AUTO_SMOOTHING): number {
  return current + (target - current) * alpha
}
