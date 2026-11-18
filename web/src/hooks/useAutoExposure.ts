import { useEffect, useRef, type RefObject } from 'react'
import { autoExposureStops, smoothExposure } from '../core/lighting'
import { FrameBrightness } from '../render/FrameBrightness'

export const AUTO_EXPOSURE_INTERVAL_MS = 500

/**
 * While enabled, measures the ORIGINAL video twice a second and nudges exposure toward a well-lit
 * picture. Measuring the original (not the adjusted canvas) means there is no feedback loop.
 */
export function useAutoExposure(
  enabled: boolean,
  videoRef: RefObject<HTMLVideoElement | null>,
  current: number,
  onExposure: (stops: number) => void,
): void {
  const latest = useRef({ current, onExposure })
  useEffect(() => {
    latest.current = { current, onExposure }
  })

  useEffect(() => {
    if (!enabled) return
    let meter: FrameBrightness | null = null
    const timer = window.setInterval(() => {
      const video = videoRef.current
      if (!video) return
      meter ??= new FrameBrightness(video)
      const mean = meter.measure()
      if (mean === null) return
      const next = smoothExposure(latest.current.current, autoExposureStops(mean))
      // Skip tiny changes so React does not re-render for nothing.
      if (Math.abs(next - latest.current.current) >= 0.01) latest.current.onExposure(next)
    }, AUTO_EXPOSURE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [enabled, videoRef])
}
