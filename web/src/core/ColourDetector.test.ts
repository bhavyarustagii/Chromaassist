import { ColourDetector, circularHueDistance, classify, classifyRgb, rgbToHsv, type ColourName } from './ColourDetector'

describe('rgbToHsv (OpenCV scale)', () => {
  it.each([
    [[255, 0, 0], { h: 0, s: 255, v: 255 }],
    [[255, 255, 0], { h: 30, s: 255, v: 255 }],
    [[0, 255, 0], { h: 60, s: 255, v: 255 }],
    [[0, 255, 255], { h: 90, s: 255, v: 255 }],
    [[0, 0, 255], { h: 120, s: 255, v: 255 }],
    [[255, 0, 255], { h: 150, s: 255, v: 255 }],
    [[255, 255, 255], { h: 0, s: 0, v: 255 }],
    [[0, 0, 0], { h: 0, s: 0, v: 0 }],
    [[128, 128, 128], { h: 0, s: 0, v: 128 }],
    [[255, 0, 10], { h: 179, s: 255, v: 255 }], // slightly magenta-red sits at the top of the scale
    [[255, 0, 1], { h: 0, s: 255, v: 255 }], // 359.8 degrees rounds to 180 and wraps to 0
  ])('%j -> %j', (rgb, hsv) => {
    expect(rgbToHsv(rgb[0], rgb[1], rgb[2])).toEqual(hsv)
  })
})

const SAMPLES: Array<[string, [number, number, number], ColourName]> = [
  ['black', [0, 0, 0], 'Black'],
  ['near black', [20, 20, 20], 'Black'],
  ['white', [255, 255, 255], 'White'],
  ['off white', [230, 230, 230], 'White'],
  ['mid grey', [128, 128, 128], 'Grey'],
  ['light grey below white cut-off', [190, 190, 190], 'Grey'],
  ['red', [255, 0, 0], 'Red'],
  ['strong red', [200, 30, 30], 'Red'],
  ['orange', [255, 165, 0], 'Orange'],
  ['saddle brown', [139, 69, 19], 'Brown'],
  ['dark orange-brown', [120, 60, 0], 'Brown'],
  ['yellow', [255, 255, 0], 'Yellow'],
  ['gold', [255, 215, 0], 'Yellow'],
  ['green', [0, 200, 0], 'Green'],
  ['cyan', [0, 255, 255], 'Cyan'],
  ['blue', [0, 0, 255], 'Blue'],
  ['purple', [128, 0, 128], 'Purple'],
  ['violet', [148, 0, 211], 'Purple'],
  ['light pink', [255, 192, 203], 'Pink'],
  ['deep pink', [255, 20, 147], 'Pink'],
]

describe('classifyRgb table', () => {
  it.each(SAMPLES)('%s %j -> %s', (_label, rgb, expected) => {
    expect(classifyRgb(rgb[0], rgb[1], rgb[2])).toBe(expected)
  })
  it('covers all 12 names', () => {
    expect(new Set(SAMPLES.map((s) => s[2])).size).toBe(12)
  })
})

describe('edge cases (OpenCV scale inputs)', () => {
  it('Black: V < 45', () => {
    expect(classify(60, 255, 44)).toBe('Black')
    expect(classify(60, 255, 45)).toBe('Green')
  })
  it('grey vs white: White needs S <= 35 and V >= 200; Grey is S <= 40', () => {
    expect(classify(0, 35, 200)).toBe('White')
    expect(classify(0, 35, 199)).toBe('Grey')
    expect(classify(0, 36, 200)).toBe('Grey')
    expect(classify(0, 40, 255)).toBe('Grey')
    expect(classify(0, 41, 255)).not.toBe('Grey')
  })
  it('brown vs orange: Brown needs H in [0,24] and 45 <= V <= 150', () => {
    expect(classify(15, 255, 150)).toBe('Brown')
    expect(classify(15, 255, 151)).toBe('Orange')
    expect(classify(15, 255, 45)).toBe('Brown')
    expect(classify(24, 255, 150)).toBe('Brown')
    expect(classify(24, 255, 151)).toBe('Yellow') // hue 23-24 is yellow once it is bright enough
    expect(classify(22, 255, 200)).toBe('Orange')
  })
  it('red wraps around: H 0-9 and 165-179', () => {
    expect(classify(0, 200, 200)).toBe('Red')
    expect(classify(9, 200, 200)).toBe('Red')
    expect(classify(10, 200, 200)).toBe('Orange')
    expect(classify(165, 200, 200)).toBe('Red')
    expect(classify(179, 200, 200)).toBe('Red')
    expect(classify(164, 200, 200)).toBe('Pink')
  })
  it('a pale red-hued colour is Pink, a strong one is Red', () => {
    expect(classify(175, 60, 255)).toBe('Pink')
    expect(classify(175, 200, 255)).toBe('Red')
  })
  it('falls back to the nearest hue centre (circular) for fractional hues between ranges', () => {
    expect(classify(9.5, 200, 200)).toBe('Orange') // closer to 16 than to 0
    expect(classify(179.5, 200, 200)).toBe('Red') // wraps: 0.5 away from 0
    expect(circularHueDistance(179, 1)).toBe(2)
    expect(circularHueDistance(10, 100)).toBe(90)
  })
  it('ColourDetector delegates to the functions', () => {
    const d = new ColourDetector()
    expect(d.classifyRgb(0, 0, 255)).toBe('Blue')
    expect(d.classifyHsv(60, 255, 255)).toBe('Green')
  })
})
