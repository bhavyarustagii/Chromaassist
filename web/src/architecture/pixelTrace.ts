import { adjustLinear, isNeutral, type Lighting } from '../core/lighting'
import { linearToSrgb, mulMatVec, shaderParams, srgbToLinear, type CvdProfile, type Mat3, type Rgb } from '../core/Recolourer'

export type TraceKey = 'source' | 'decode' | 'light' | 'lost' | 'shift' | 'corrected' | 'simulate' | 'encode'

export interface TraceStage {
  key: TraceKey
  title: string
  /** The maths, as the fragment shader writes it. */
  formula: string
  values: Rgb
  space: 'sRGB 0..1' | 'linear light' | 'difference'
  /** The colour a viewer would see at this point, 0..255 per channel, for the packet in the diagram. */
  swatch: readonly [number, number, number]
}

export interface PixelTrace {
  stages: TraceStage[]
  /** The pixel the screen shows, 0..255. */
  final255: readonly [number, number, number]
  matrices: { sim: Mat3; shift: Mat3; strength: number }
}

export interface TraceOptions {
  lighting?: Lighting
  simulateView?: boolean
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const map3 = (v: Rgb, f: (x: number) => number): [number, number, number] => [f(v[0]), f(v[1]), f(v[2])]
const to255 = (v: Rgb): [number, number, number] => map3(v, (x) => Math.round(clamp01(linearToSrgb(clamp01(x))) * 255))

/**
 * Follows one pixel through the same steps as the fragment shader (render/shaders.ts), using the app's own functions.
 * `rgb` is the camera pixel in sRGB 0..1. Stages that do nothing for these settings (lighting neutral, simulate off)
 * are left out, as the shader skips them too.
 */
export function tracePixel(rgb: Rgb, profile: CvdProfile, { lighting, simulateView = false }: TraceOptions = {}): PixelTrace {
  const { sim, shift, strength } = shaderParams(profile)
  const stages: TraceStage[] = []

  stages.push({
    key: 'source',
    title: 'Camera pixel',
    formula: 'texture2D(uTex, vUv).rgb',
    values: rgb,
    space: 'sRGB 0..1',
    swatch: map3(rgb, (x) => Math.round(clamp01(x) * 255)),
  })

  let lin: Rgb = map3(rgb, srgbToLinear)
  stages.push({ key: 'decode', title: 'Decode to linear light', formula: 'toLinear(src)', values: lin, space: 'linear light', swatch: to255(lin) })

  if (lighting && !isNeutral(lighting)) {
    lin = map3(lin, (x) => adjustLinear(x, lighting))
    stages.push({
      key: 'light',
      title: 'Brightness and contrast',
      formula: 'pow(lin * 2^exposure / 0.18, contrast) * 0.18',
      values: lin,
      space: 'linear light',
      swatch: to255(lin),
    })
  }

  const seen = mulMatVec(sim, lin)
  const lost: Rgb = [lin[0] - seen[0], lin[1] - seen[1], lin[2] - seen[2]]
  stages.push({ key: 'lost', title: 'Difference the viewer cannot see', formula: 'lost = lin - uSim * lin', values: lost, space: 'difference', swatch: to255(lin) })

  const moved = mulMatVec(shift, lost)
  const added: Rgb = [strength * moved[0], strength * moved[1], strength * moved[2]]
  stages.push({ key: 'shift', title: 'Move it into colours they can see', formula: 'uStrength * (uShift * lost)', values: added, space: 'difference', swatch: to255(lin) })

  let out: Rgb = [clamp01(lin[0] + added[0]), clamp01(lin[1] + added[1]), clamp01(lin[2] + added[2])]
  stages.push({ key: 'corrected', title: 'Add it back', formula: 'clamp(lin + shifted, 0, 1)', values: out, space: 'linear light', swatch: to255(out) })

  if (simulateView) {
    const s = mulMatVec(sim, out)
    out = [clamp01(s[0]), clamp01(s[1]), clamp01(s[2])]
    stages.push({ key: 'simulate', title: 'Show what they would see', formula: 'clamp(uSim * outLin, 0, 1)', values: out, space: 'linear light', swatch: to255(out) })
  }

  const encoded = map3(out, (x) => linearToSrgb(clamp01(x)))
  const final255 = to255(out)
  stages.push({ key: 'encode', title: 'Encode back to sRGB', formula: 'toSrgb(outLin)', values: encoded, space: 'sRGB 0..1', swatch: final255 })

  return { stages, final255, matrices: { sim, shift, strength } }
}

/** The stage a diagram step points at, or the nearest earlier one when that stage was skipped. */
export function stageFor(trace: PixelTrace, key: TraceKey): TraceStage {
  const order: TraceKey[] = ['source', 'decode', 'light', 'lost', 'shift', 'corrected', 'simulate', 'encode']
  for (let i = order.indexOf(key); i >= 0; i--) {
    const hit = trace.stages.find((s) => s.key === order[i])
    if (hit) return hit
  }
  return trace.stages[0]
}

export const hexOf = (c: readonly [number, number, number]): string => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
export const rgbOfHex = (hex: string): Rgb => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.5, 0.5, 0.5]
}
