import { Recolourer } from '../core/Recolourer'
import { processPixels } from './processPixels'

const px = (...rgba: number[]) => new Uint8ClampedArray(rgba)

describe('processPixels', () => {
  it('leaves pixels unchanged for a normal profile and keeps alpha', () => {
    const src = px(200, 40, 40, 255, 10, 200, 90, 128)
    const out = processPixels(src, new Recolourer({ type: 'normal', severity: 1, strength: 1 }), 'corrected', false)
    expect(Array.from(out)).toEqual(Array.from(src))
  })
  it('changes red under a simulated deutan view', () => {
    const src = px(209, 55, 47, 255)
    const out = processPixels(src, new Recolourer({ type: 'deutan', severity: 1, strength: 1 }), 'original', true)
    expect(Array.from(out.slice(0, 3))).not.toEqual([209, 55, 47])
    expect(out[3]).toBe(255)
  })
  it('recolouring pulls red and green apart in the simulated deutan view', () => {
    const red = [209, 55, 47]
    const green = [78, 154, 58]
    const src = px(...red, 255, ...green, 255)
    const rec = new Recolourer({ type: 'deutan', severity: 1, strength: 1 })
    const dist = (o: Uint8ClampedArray) => Math.hypot(o[0] - o[4], o[1] - o[5], o[2] - o[6])
    const before = dist(processPixels(src, rec, 'original', true))
    const after = dist(processPixels(src, rec, 'corrected', true))
    expect(after).toBeGreaterThan(before)
  })
})
