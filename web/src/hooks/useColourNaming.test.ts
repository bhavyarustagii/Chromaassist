import { act, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import { classifyRgb } from '../core/ColourDetector'
import { adjustRgb255 } from '../core/lighting'
import type { Rgb255 } from '../core/sampling'
import type { SpeechAnnouncer } from '../speech/SpeechOutput'
import { SAMPLE_INTERVAL_MS, useColourNaming } from './useColourNaming'

const sampleMock = vi.hoisted(() => vi.fn())
vi.mock('../render/VideoSampler', () => ({
  VideoSampler: class {
    sample = sampleMock
  },
}))

function refs(ready = true) {
  const video = { readyState: ready ? 4 : 0, videoWidth: 640, videoHeight: 480 } as unknown as HTMLVideoElement
  const container = { getBoundingClientRect: () => ({ width: 640, height: 480 }) } as unknown as HTMLElement
  return {
    videoRef: { current: video } as RefObject<HTMLVideoElement | null>,
    containerRef: { current: container } as RefObject<HTMLElement | null>,
  }
}

function params(over: Partial<Parameters<typeof useColourNaming>[0]> = {}) {
  return { enabled: true, ...refs(), reticle: { x: 0.5, y: 0.5 }, mirror: false, announcer: null, speechOn: false, ...over }
}

beforeEach(() => {
  vi.useFakeTimers()
  sampleMock.mockReset()
})
afterEach(() => vi.useRealTimers())

const run = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('useColourNaming', () => {
  it('publishes a label and swatch once the colour has been steady', () => {
    const rgb: Rgb255 = [200, 20, 20]
    sampleMock.mockReturnValue(rgb)
    const { result } = renderHook(() => useColourNaming(params()))
    expect(result.current.label).toBeNull()
    run(SAMPLE_INTERVAL_MS * 6)
    expect(result.current.label).toBe(classifyRgb(...rgb))
    expect(result.current.swatch).toEqual(rgb)
  })

  it('names the colour as seen after the lighting adjustment', () => {
    sampleMock.mockReturnValue([20, 20, 20])
    const lighting = { exposure: 2, contrast: 1 }
    const { result } = renderHook(() => useColourNaming(params({ lighting })))
    run(SAMPLE_INTERVAL_MS * 6)
    expect(result.current.swatch).toEqual(adjustRgb255([20, 20, 20], lighting))
  })

  it('refreshes the swatch when the lighting changes the colour but not its name', () => {
    sampleMock.mockReturnValue([160, 30, 30])
    const base = params() // same refs on every render, so the hook keeps its state
    const { result, rerender } = renderHook((p: Parameters<typeof useColourNaming>[0]) => useColourNaming(p), {
      initialProps: base,
    })
    run(SAMPLE_INTERVAL_MS * 6)
    const first = result.current.swatch
    expect(first).toEqual([160, 30, 30])
    rerender({ ...base, lighting: { exposure: 0.1, contrast: 1 } })
    run(SAMPLE_INTERVAL_MS * 6)
    expect(result.current.swatch).toEqual(first) // tiny change: no re-render
    rerender({ ...base, lighting: { exposure: 0.5, contrast: 1 } })
    run(SAMPLE_INTERVAL_MS * 6)
    expect(result.current.label).toBe(classifyRgb(160, 30, 30)) // same name
    expect(result.current.swatch).toEqual(adjustRgb255([160, 30, 30], { exposure: 0.5, contrast: 1 }))
  })

  it('does nothing when disabled', () => {
    sampleMock.mockReturnValue([200, 20, 20])
    const { result } = renderHook(() => useColourNaming(params({ enabled: false })))
    run(1000)
    expect(sampleMock).not.toHaveBeenCalled()
    expect(result.current).toEqual({ label: null, swatch: null })
  })

  it('skips sampling until the video has a frame, and when sampling fails', () => {
    const notReady = renderHook(() => useColourNaming(params({ ...refs(false) })))
    run(500)
    expect(sampleMock).not.toHaveBeenCalled()
    sampleMock.mockReturnValue(null)
    const failing = renderHook(() => useColourNaming(params()))
    run(500)
    expect(failing.result.current.label).toBeNull()
    expect(notReady.result.current.label).toBeNull()
  })

  it('tells the announcer about every sample only while speech is on', () => {
    sampleMock.mockReturnValue([200, 20, 20])
    const update = vi.fn()
    const announcer = { update } as unknown as SpeechAnnouncer
    renderHook(() => useColourNaming(params({ announcer, speechOn: false })))
    run(300)
    expect(update).not.toHaveBeenCalled()
    renderHook(() => useColourNaming(params({ announcer, speechOn: true })))
    run(300)
    expect(update).toHaveBeenCalledWith(classifyRgb(200, 20, 20), expect.any(Number))
  })

  it('stops its timer on unmount', () => {
    sampleMock.mockReturnValue([200, 20, 20])
    const { unmount } = renderHook(() => useColourNaming(params()))
    run(SAMPLE_INTERVAL_MS)
    const calls = sampleMock.mock.calls.length
    unmount()
    run(1000)
    expect(sampleMock.mock.calls.length).toBe(calls)
  })
})
