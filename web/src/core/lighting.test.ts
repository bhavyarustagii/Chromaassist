import {
  AUTO_TARGET_LINEAR,
  LIGHTING_LIMITS,
  NEUTRAL_LIGHTING,
  adjustLinear,
  adjustRgb255,
  autoExposureStops,
  clamp,
  isNeutral,
  linearToSrgb,
  meanLinearLuma,
  smoothExposure,
  srgbToLinear,
} from './lighting'

describe('sRGB transfer', () => {
  it('round-trips and hits the ends', () => {
    expect(srgbToLinear(0)).toBe(0)
    expect(srgbToLinear(1)).toBeCloseTo(1)
    for (const v of [0.01, 0.2, 0.5, 0.9]) expect(linearToSrgb(srgbToLinear(v))).toBeCloseTo(v, 6)
  })
})

describe('adjustLinear', () => {
  it('is the identity at neutral settings', () => {
    for (const x of [0.001, 0.05, 0.18, 0.6, 1]) expect(adjustLinear(x, NEUTRAL_LIGHTING)).toBeCloseTo(x, 6)
  })
  it('+1 stop doubles the light, -1 halves it (at contrast 1)', () => {
    expect(adjustLinear(0.1, { exposure: 1, contrast: 1 })).toBeCloseTo(0.2)
    expect(adjustLinear(0.1, { exposure: -1, contrast: 1 })).toBeCloseTo(0.05)
  })
  it('clamps to 0..1 and keeps black black', () => {
    expect(adjustLinear(0.9, { exposure: 2, contrast: 1 })).toBe(1)
    expect(adjustLinear(0, { exposure: 2, contrast: 1.6 })).toBeLessThan(1e-6)
  })
  it('contrast pivots on mid-grey: darker goes darker, lighter goes lighter', () => {
    const c = { exposure: 0, contrast: 1.5 }
    expect(adjustLinear(0.18, c)).toBeCloseTo(0.18)
    expect(adjustLinear(0.05, c)).toBeLessThan(0.05)
    expect(adjustLinear(0.5, c)).toBeGreaterThan(0.5)
  })
})

describe('adjustRgb255', () => {
  it('returns the same colour when neutral', () => {
    const c = [10, 20, 30] as const
    expect(adjustRgb255(c, NEUTRAL_LIGHTING)).toBe(c)
  })
  it('brightens a dark colour and darkens a bright one with negative exposure', () => {
    const dark = adjustRgb255([20, 20, 20], { exposure: 2, contrast: 1 })
    expect(dark[0]).toBeGreaterThan(20)
    expect(dark[0]).toBe(dark[1])
    const bright = adjustRgb255([200, 200, 200], { exposure: -1, contrast: 1 })
    expect(bright[0]).toBeLessThan(200)
  })
  it('stays within 0..255', () => {
    expect(adjustRgb255([255, 255, 255], { exposure: 2, contrast: 1.6 })).toEqual([255, 255, 255])
    adjustRgb255([0, 0, 0], { exposure: -2, contrast: 0.6 }).forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(255)
    })
  })
})

describe('isNeutral and clamp', () => {
  it('detects neutral', () => {
    expect(isNeutral(NEUTRAL_LIGHTING)).toBe(true)
    expect(isNeutral({ exposure: 0.1, contrast: 1 })).toBe(false)
    expect(isNeutral({ exposure: 0, contrast: 1.1 })).toBe(false)
  })
  it('clamps', () => {
    expect([clamp(-1, 0, 1), clamp(0.5, 0, 1), clamp(2, 0, 1)]).toEqual([0, 0.5, 1])
  })
})

describe('meanLinearLuma', () => {
  it('is 0 for empty data, 0 for black and 1 for white', () => {
    expect(meanLinearLuma([])).toBe(0)
    expect(meanLinearLuma([0, 0, 0, 255])).toBe(0)
    expect(meanLinearLuma([255, 255, 255, 255])).toBeCloseTo(1)
  })
  it('averages pixels and ignores alpha', () => {
    expect(meanLinearLuma([255, 255, 255, 0, 0, 0, 0, 0])).toBeCloseTo(0.5)
  })
  it('weights green most (Rec. 709)', () => {
    expect(meanLinearLuma([0, 255, 0, 255])).toBeGreaterThan(meanLinearLuma([255, 0, 0, 255]))
    expect(meanLinearLuma([255, 0, 0, 255])).toBeGreaterThan(meanLinearLuma([0, 0, 255, 255]))
  })
})

describe('autoExposureStops', () => {
  it('is 0 at the target brightness', () => {
    expect(autoExposureStops(AUTO_TARGET_LINEAR)).toBeCloseTo(0)
  })
  it('brightens dark scenes and darkens bright ones', () => {
    expect(autoExposureStops(AUTO_TARGET_LINEAR / 2)).toBeCloseTo(1)
    expect(autoExposureStops(AUTO_TARGET_LINEAR * 2)).toBeCloseTo(-1)
  })
  it('stays inside the slider range, including a fully black frame', () => {
    expect(autoExposureStops(1e-9)).toBe(LIGHTING_LIMITS.exposure.max)
    expect(autoExposureStops(0)).toBe(LIGHTING_LIMITS.exposure.max)
    expect(autoExposureStops(1)).toBe(LIGHTING_LIMITS.exposure.min)
  })
})

describe('smoothExposure', () => {
  it('moves part of the way and converges', () => {
    expect(smoothExposure(0, 1, 0.5)).toBe(0.5)
    let v = 0
    for (let i = 0; i < 40; i++) v = smoothExposure(v, 1.5)
    expect(v).toBeCloseTo(1.5, 3)
  })
})
