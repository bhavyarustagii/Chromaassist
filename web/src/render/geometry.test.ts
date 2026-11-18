import { backingSize, capRenderSize, containScale } from './geometry'

describe('containScale', () => {
  it('letterboxes a wide video in a square canvas', () => {
    const [sx, sy] = containScale(1600, 900, 800, 800)
    expect(sx).toBe(1)
    expect(sy).toBeCloseTo(900 / 1600, 5)
  })
  it('pillarboxes a wide video in a tall canvas', () => {
    const [sx, sy] = containScale(1600, 900, 400, 800)
    expect(sx).toBe(1)
    expect(sy).toBeCloseTo((400 / 800) / (1600 / 900), 5)
  })
  it('pillarboxes a narrow video in a wide canvas', () => {
    const [sx, sy] = containScale(900, 1600, 1600, 900)
    expect(sy).toBe(1)
    expect(sx).toBeLessThan(1)
  })
  it('is 1:1 when aspects match, and safe for zero sizes', () => {
    expect(containScale(1280, 720, 640, 360)).toEqual([1, 1])
    expect(containScale(0, 0, 100, 100)).toEqual([1, 1])
  })
})

describe('backingSize', () => {
  it('caps devicePixelRatio at 2', () => {
    expect(backingSize(500, 300, 3)).toEqual([1000, 600])
  })
  it('never goes below ratio 1 or size 1', () => {
    expect(backingSize(500, 300, 0.5)).toEqual([500, 300])
    expect(backingSize(0, 0, 1)).toEqual([1, 1])
  })
})

describe('capRenderSize', () => {
  it('shrinks a canvas that is larger than the video', () => {
    const [w, h] = capRenderSize(2000, 1124, 1280, 720)
    expect(w).toBeLessThanOrEqual(1282)
    expect(h).toBeLessThanOrEqual(721)
    expect(w / h).toBeCloseTo(2000 / 1124, 1)
  })
  it('never enlarges a smaller canvas', () => {
    expect(capRenderSize(640, 360, 1280, 720)).toEqual([640, 360])
  })
  it('counts only the video area when it is letterboxed', () => {
    // Tall canvas: a 1280x720 video fills the width, so the width is what gets capped.
    const [w] = capRenderSize(2560, 2560, 1280, 720)
    expect(w).toBe(1280)
  })
  it('returns the input for invalid sizes', () => {
    expect(capRenderSize(800, 600, 0, 0)).toEqual([800, 600])
    expect(capRenderSize(0, 0, 1280, 720)).toEqual([1, 1])
  })
})
