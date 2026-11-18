import { act, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import { AUTO_EXPOSURE_INTERVAL_MS, useAutoExposure } from './useAutoExposure'

const measure = vi.hoisted(() => vi.fn())
vi.mock('../render/FrameBrightness', () => ({
  FrameBrightness: class {
    measure = measure
  },
}))

const videoRef = { current: document.createElement('video') } as RefObject<HTMLVideoElement | null>
beforeEach(() => {
  vi.useFakeTimers()
  measure.mockReset()
})
afterEach(() => vi.useRealTimers())
const tick = () => act(() => void vi.advanceTimersByTime(AUTO_EXPOSURE_INTERVAL_MS))

describe('useAutoExposure', () => {
  it('moves exposure part of the way toward what a dark scene needs', () => {
    measure.mockReturnValue(0.045) // needs +2 stops; one smoothed step is 30% of that
    const onExposure = vi.fn()
    renderHook(() => useAutoExposure(true, videoRef, 0, onExposure))
    tick()
    expect(onExposure).toHaveBeenCalledTimes(1)
    expect(onExposure.mock.calls[0][0]).toBeCloseTo(0.6)
  })
  it('darkens a very bright scene', () => {
    measure.mockReturnValue(0.72)
    const onExposure = vi.fn()
    renderHook(() => useAutoExposure(true, videoRef, 0, onExposure))
    tick()
    expect(onExposure.mock.calls[0][0]).toBeLessThan(0)
  })
  it('does nothing when off, with no frame, or when already well exposed', () => {
    const onExposure = vi.fn()
    measure.mockReturnValue(0.045)
    renderHook(() => useAutoExposure(false, videoRef, 0, onExposure))
    tick()
    measure.mockReturnValue(null)
    renderHook(() => useAutoExposure(true, videoRef, 0, onExposure))
    tick()
    measure.mockReturnValue(0.18)
    renderHook(() => useAutoExposure(true, videoRef, 0, onExposure))
    tick()
    expect(onExposure).not.toHaveBeenCalled()
  })
  it('stops measuring on unmount', () => {
    measure.mockReturnValue(0.045)
    const { unmount } = renderHook(() => useAutoExposure(true, videoRef, 0, vi.fn()))
    tick()
    const n = measure.mock.calls.length
    unmount()
    tick()
    expect(measure.mock.calls.length).toBe(n)
  })
})
