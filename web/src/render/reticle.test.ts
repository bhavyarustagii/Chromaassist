import { clampToVideo, containerToVideoUv, moveByKey, videoRect } from './reticle'

const wide = { w: 1600, h: 900 }

describe('videoRect (object-fit: contain)', () => {
  it('fills the container when aspects match', () => {
    expect(videoRect(wide, { w: 800, h: 450 })).toEqual({ x0: 0, y0: 0, x1: 1, y1: 1 })
  })
  it('letterboxes a wide video in a square container', () => {
    const r = videoRect(wide, { w: 800, h: 800 })
    expect(r.x0).toBe(0)
    expect(r.x1).toBe(1)
    expect(r.y0).toBeCloseTo((1 - 900 / 1600) / 2)
    expect(r.y1).toBeCloseTo(1 - r.y0)
  })
})

describe('containerToVideoUv', () => {
  it('maps the container centre to the video centre, mirrored or not', () => {
    expect(containerToVideoUv({ x: 0.5, y: 0.5 }, wide, { w: 800, h: 800 }, false)).toEqual({ u: 0.5, v: 0.5 })
    const m = containerToVideoUv({ x: 0.5, y: 0.5 }, wide, { w: 800, h: 800 }, true)
    expect(m.u).toBeCloseTo(0.5)
    expect(m.v).toBeCloseTo(0.5)
  })
  it('mirror flips u only', () => {
    const p = { x: 0.2, y: 0.5 }
    const plain = containerToVideoUv(p, wide, { w: 800, h: 450 }, false)
    const mirrored = containerToVideoUv(p, wide, { w: 800, h: 450 }, true)
    expect(plain.u).toBeCloseTo(0.2)
    expect(mirrored.u).toBeCloseTo(0.8)
    expect(mirrored.v).toBeCloseTo(plain.v)
  })
  it('accounts for letterbox bars: top of the visible video is v = 0', () => {
    const r = videoRect(wide, { w: 800, h: 800 })
    expect(containerToVideoUv({ x: 0.5, y: r.y0 }, wide, { w: 800, h: 800 }, false).v).toBeCloseTo(0)
    expect(containerToVideoUv({ x: 0.5, y: r.y1 }, wide, { w: 800, h: 800 }, false).v).toBeCloseTo(1)
  })
  it('clamps positions in the bars to the video edge', () => {
    expect(containerToVideoUv({ x: 0.5, y: 0 }, wide, { w: 800, h: 800 }, false).v).toBe(0)
  })
})

describe('clampToVideo and moveByKey', () => {
  it('keeps the reticle inside the visible video', () => {
    const r = videoRect(wide, { w: 800, h: 800 })
    const p = clampToVideo({ x: 2, y: 0 }, wide, { w: 800, h: 800 })
    expect(p.x).toBe(1)
    expect(p.y).toBeCloseTo(r.y0)
  })
  it('moves with arrow keys, 5x further with shift, ignores other keys', () => {
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'ArrowRight', false)).toEqual({ x: 0.51, y: 0.5 })
    const up = moveByKey({ x: 0.5, y: 0.5 }, 'ArrowUp', true)
    expect(up?.y).toBeCloseTo(0.45)
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'a', false)).toBeNull()
  })
})
