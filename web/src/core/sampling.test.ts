import { StabilityTracker, medianRgb } from './sampling'

describe('medianRgb', () => {
  it('takes the per-channel median and ignores alpha', () => {
    const data = [10, 200, 0, 255, 20, 100, 0, 0, 30, 50, 255, 7, 1000 % 256, 0, 0, 255, 5, 0, 0, 255]
    // reds: 10,20,30,232,5 -> sorted 5,10,20,30,232 -> 20 ; greens 200,100,50,0,0 -> 50 ; blues 0,0,255,0,0 -> 0
    expect(medianRgb(data)).toEqual([20, 50, 0])
  })
  it('resists outliers that would wreck a mean', () => {
    const px = [[100, 100, 100], [100, 100, 100], [100, 100, 100], [255, 255, 255], [0, 0, 0]].flatMap((p) => [...p, 255])
    expect(medianRgb(px)).toEqual([100, 100, 100])
  })
  it('averages the two middle values for an even count and handles empty data', () => {
    expect(medianRgb([0, 0, 0, 255, 100, 100, 100, 255])).toEqual([50, 50, 50])
    expect(medianRgb([])).toBeNull()
  })
})

describe('StabilityTracker', () => {
  it('returns null until a value has been stable for the window, then keeps the last stable value', () => {
    const t = new StabilityTracker<string>(300)
    expect(t.update('Red', 0)).toBeNull()
    expect(t.update('Red', 200)).toBeNull()
    expect(t.update('Red', 300)).toBe('Red')
    expect(t.update('Blue', 350)).toBe('Red') // new candidate still settling
    expect(t.update('Blue', 600)).toBe('Red')
    expect(t.update('Blue', 650)).toBe('Blue')
  })
  it('a flicker resets the timer', () => {
    const t = new StabilityTracker<string>(300)
    t.update('Red', 0)
    t.update('Green', 200)
    expect(t.update('Red', 400)).toBeNull()
  })
})
