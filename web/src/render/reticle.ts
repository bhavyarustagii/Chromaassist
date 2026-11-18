import { containScale } from './geometry'

export interface Size {
  w: number
  h: number
}
export interface Point {
  x: number
  y: number
}

/** Rectangle (as fractions of the container) that the video occupies with object-fit: contain. */
export function videoRect(video: Size, container: Size): { x0: number; y0: number; x1: number; y1: number } {
  const [sx, sy] = containScale(video.w, video.h, container.w, container.h)
  return { x0: (1 - sx) / 2, y0: (1 - sy) / 2, x1: (1 + sx) / 2, y1: (1 + sy) / 2 }
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))

/** Keep a reticle position (container fractions) inside the visible video. */
export function clampToVideo(p: Point, video: Size, container: Size): Point {
  const r = videoRect(video, container)
  return { x: clamp(p.x, r.x0, r.x1), y: clamp(p.y, r.y0, r.y1) }
}

/**
 * Convert a reticle position (fractions of the container) into normalised video coordinates (0..1),
 * accounting for letterboxing (contain) and the mirrored (selfie) display. The result is in the
 * ORIGINAL, unmirrored video frame, which is what the sampler reads.
 */
export function containerToVideoUv(p: Point, video: Size, container: Size, mirror: boolean): { u: number; v: number } {
  const r = videoRect(video, container)
  const uDisplay = clamp((p.x - r.x0) / (r.x1 - r.x0), 0, 1)
  const v = clamp((p.y - r.y0) / (r.y1 - r.y0), 0, 1)
  return { u: mirror ? 1 - uDisplay : uDisplay, v }
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

/** Move a reticle with an arrow key. Returns null for other keys. Shift moves 5x further. */
export function moveByKey(p: Point, key: string, shift: boolean, step = 0.01): Point | null {
  const d = ARROWS[key]
  if (!d) return null
  const k = shift ? step * 5 : step
  return { x: p.x + d.x * k, y: p.y + d.y * k }
}
