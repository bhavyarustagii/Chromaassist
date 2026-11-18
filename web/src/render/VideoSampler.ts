import { medianRgb, type Rgb255 } from '../core/sampling'

/**
 * Samples the ORIGINAL video (not the recoloured WebGL canvas) around a point: draws a small crop
 * into a tiny offscreen 2D canvas and returns the per-channel median colour. Never reads the main canvas.
 */
export class VideoSampler {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly video: HTMLVideoElement
  private readonly size: number
  private readonly cropFraction: number

  /** size: edge of the offscreen canvas in pixels. cropFraction: crop edge as a fraction of the shorter video side. */
  constructor(video: HTMLVideoElement, size = 8, cropFraction = 0.04) {
    this.video = video
    this.size = size
    this.cropFraction = cropFraction
    this.canvas = document.createElement('canvas')
    this.canvas.width = size
    this.canvas.height = size
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })
  }

  /** (u, v) in 0..1 of the original video frame. */
  sample(u: number, v: number): Rgb255 | null {
    const { video, ctx, size } = this
    if (!ctx || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return null
    const vw = video.videoWidth
    const vh = video.videoHeight
    const crop = Math.max(2, Math.round(Math.min(vw, vh) * this.cropFraction))
    const sx = Math.min(vw - crop, Math.max(0, Math.round(u * vw - crop / 2)))
    const sy = Math.min(vh - crop, Math.max(0, Math.round(v * vh - crop / 2)))
    try {
      ctx.drawImage(video, sx, sy, crop, crop, 0, 0, size, size)
      return medianRgb(ctx.getImageData(0, 0, size, size).data)
    } catch {
      return null
    }
  }
}
