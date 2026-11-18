import { COLOUR_CONFIG, type ColourConfig } from './colourConfig'

export type ColourName =
  | 'Black' | 'White' | 'Grey' | 'Brown' | 'Red' | 'Orange'
  | 'Yellow' | 'Green' | 'Cyan' | 'Blue' | 'Purple' | 'Pink'

export interface Hsv {
  /** 0..179 (OpenCV scale) */
  h: number
  /** 0..255 */
  s: number
  /** 0..255 */
  v: number
}

/** RGB 0..255 -> HSV in OpenCV 8-bit scale (H = degrees / 2, S and V 0..255), rounded like OpenCV. */
export function rgbToHsv(r: number, g: number, b: number): Hsv {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const v = max
  const s = max === 0 ? 0 : (d / max) * 255
  let deg = 0
  if (d !== 0) {
    if (max === r) deg = 60 * (((g - b) / d) % 6)
    else if (max === g) deg = 60 * ((b - r) / d + 2)
    else deg = 60 * ((r - g) / d + 4)
    if (deg < 0) deg += 360
  }
  return { h: Math.round(deg / 2) % 180, s: Math.round(s), v: Math.round(v) }
}

const inRange = (x: number, [lo, hi]: readonly [number, number] | readonly number[]): boolean => x >= lo && x <= hi

/** Shortest distance between two hues on the 0..180 circle. */
export function circularHueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 180
  return Math.min(d, 180 - d)
}

export function classify(h: number, s: number, v: number, c: ColourConfig = COLOUR_CONFIG): ColourName {
  if (v < c.blackMaxV) return 'Black'
  if (s <= c.whiteMaxS && v >= c.whiteMinV) return 'White'
  if (s <= c.greyMaxS) return 'Grey'
  if (inRange(h, c.brownHue) && v >= c.brownV[0] && v <= c.brownV[1]) return 'Brown'
  const redHue = c.redHue.some((r) => inRange(h, r))
  if (redHue && s <= c.pinkMaxSaturationForRedHue) return 'Pink'
  if (redHue) return 'Red'
  for (const { name, range } of c.hueRanges) if (inRange(h, range)) return name

  // Fractional hues between two integer ranges: pick the nearest hue centre on the circle.
  let best: ColourName = 'Red'
  let bestDistance = Infinity
  for (const [name, centre] of Object.entries(c.hueCentres) as Array<[ColourName, number]>) {
    const dist = circularHueDistance(h, centre)
    if (dist < bestDistance) {
      best = name
      bestDistance = dist
    }
  }
  return best
}

export function classifyRgb(r: number, g: number, b: number, c: ColourConfig = COLOUR_CONFIG): ColourName {
  const { h, s, v } = rgbToHsv(r, g, b)
  return classify(h, s, v, c)
}

/** Small wrapper so the app can hold "the current detector" with a swappable config. */
export class ColourDetector {
  private readonly config: ColourConfig

  constructor(config: ColourConfig = COLOUR_CONFIG) {
    this.config = config
  }
  classifyHsv(h: number, s: number, v: number): ColourName {
    return classify(h, s, v, this.config)
  }
  classifyRgb(r: number, g: number, b: number): ColourName {
    return classifyRgb(r, g, b, this.config)
  }
}
