import type { Recolourer, Side } from '../core/Recolourer'

/** Run RGBA pixel data through a Recolourer. Alpha is preserved. Caches per unique colour. */
export function processPixels(src: Uint8ClampedArray, recolourer: Recolourer, side: Side, simulateView: boolean): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length)
  const cache = new Map<number, number>()
  for (let i = 0; i < src.length; i += 4) {
    const key = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2]
    let packed = cache.get(key)
    if (packed === undefined) {
      const [r, g, b] = recolourer.apply([src[i] / 255, src[i + 1] / 255, src[i + 2] / 255], side, simulateView)
      packed = (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255)
      cache.set(key, packed)
    }
    out[i] = packed >> 16
    out[i + 1] = (packed >> 8) & 255
    out[i + 2] = packed & 255
    out[i + 3] = src[i + 3]
  }
  return out
}
