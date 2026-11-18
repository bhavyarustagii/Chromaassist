import { meanLinearLuma } from '../core/lighting'

/** Measures the average brightness of the whole ORIGINAL video frame using a tiny offscreen canvas. */
export class FrameBrightness {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly video: HTMLVideoElement
  private readonly w: number
  private readonly h: number

  constructor(video: HTMLVideoElement, w = 16, h = 9) {
    this.video = video
    this.w = w
    this.h = h
    this.canvas = document.createElement('canvas')
    this.canvas.width = w
    this.canvas.height = h
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })
  }

  /** Mean linear luminance 0..1, or null when there is no frame yet. */
  measure(): number | null {
    const { ctx, video, w, h } = this
    if (!ctx || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return null
    try {
      ctx.drawImage(video, 0, 0, w, h)
      return meanLinearLuma(ctx.getImageData(0, 0, w, h).data)
    } catch {
      return null
    }
  }
}
