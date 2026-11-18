import { useEffect, useRef, useState, type RefObject } from 'react'
import { classifyRgb, type ColourName } from '../core/ColourDetector'
import { StabilityTracker, type Rgb255 } from '../core/sampling'
import { containerToVideoUv, type Point } from '../render/reticle'
import { VideoSampler } from '../render/VideoSampler'
import type { SpeechAnnouncer } from '../speech/SpeechOutput'

export const SAMPLE_INTERVAL_MS = 100 // about 10 Hz
export const LABEL_STABLE_MS = 300

interface Params {
  enabled: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  containerRef: RefObject<HTMLElement | null>
  reticle: Point
  mirror: boolean
  announcer: SpeechAnnouncer | null
  speechOn: boolean
}

export interface ColourReading {
  label: ColourName | null
  swatch: Rgb255 | null
}

const EMPTY: ColourReading = { label: null, swatch: null }

/** Samples the original video around the reticle at about 10 Hz and publishes a label once it is stable. */
export function useColourNaming(params: Params): ColourReading {
  const [reading, setReading] = useState<ColourReading>(EMPTY)
  const latest = useRef(params)
  useEffect(() => {
    latest.current = params
  })

  const { enabled, videoRef } = params
  useEffect(() => {
    if (!enabled) return
    const tracker = new StabilityTracker<ColourName>(LABEL_STABLE_MS)
    let sampler: VideoSampler | null = null
    let shown: ColourName | null = null

    const timer = window.setInterval(() => {
      const p = latest.current
      const video = videoRef.current
      const container = p.containerRef.current
      if (!video || !container || video.readyState < 2 || video.videoWidth === 0) return
      sampler ??= new VideoSampler(video)
      const rect = container.getBoundingClientRect()
      const uv = containerToVideoUv(p.reticle, { w: video.videoWidth, h: video.videoHeight }, { w: rect.width, h: rect.height }, p.mirror)
      const rgb = sampler.sample(uv.u, uv.v)
      if (!rgb) return
      const name = classifyRgb(rgb[0], rgb[1], rgb[2])
      const now = performance.now()
      const stable = tracker.update(name, now)
      if (stable && stable !== shown) {
        shown = stable
        setReading({ label: stable, swatch: rgb })
      }
      if (p.speechOn && p.announcer) p.announcer.update(name, now)
    }, SAMPLE_INTERVAL_MS)

    return () => window.clearInterval(timer)
  }, [enabled, videoRef])

  return enabled ? reading : EMPTY
}
