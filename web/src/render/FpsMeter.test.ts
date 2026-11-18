import { FpsMeter } from './FpsMeter'

describe('FpsMeter', () => {
  it('is 0 before two frames', () => {
    const m = new FpsMeter()
    expect(m.value).toBe(0)
    m.tick(0)
    expect(m.value).toBe(0)
  })
  it('measures a steady 60 fps', () => {
    const m = new FpsMeter()
    for (let i = 0; i <= 120; i++) m.tick((i * 1000) / 60)
    expect(m.value).toBeCloseTo(60, 0)
  })
  it('forgets frames older than the window', () => {
    const m = new FpsMeter(1000)
    for (let i = 0; i < 60; i++) m.tick(i * 10) // 100 fps burst
    for (let i = 0; i <= 30; i++) m.tick(5000 + i * (1000 / 30)) // then 30 fps
    expect(m.value).toBeCloseTo(30, 0)
  })
  it('reset clears samples', () => {
    const m = new FpsMeter()
    m.tick(0); m.tick(16)
    m.reset()
    expect(m.value).toBe(0)
  })
})
