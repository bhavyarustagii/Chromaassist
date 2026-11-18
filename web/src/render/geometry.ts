/**
 * Clip-space scale that fits a video of size (vw, vh) inside a canvas of size
 * (cw, ch) without cropping (CSS object-fit: contain). Returns [sx, sy] in 0..1.
 */
export function containScale(vw: number, vh: number, cw: number, ch: number): [number, number] {
  if (vw <= 0 || vh <= 0 || cw <= 0 || ch <= 0) return [1, 1]
  const videoAspect = vw / vh
  const canvasAspect = cw / ch
  return videoAspect > canvasAspect ? [1, canvasAspect / videoAspect] : [videoAspect / canvasAspect, 1]
}

/** Canvas backing-store size: CSS size times devicePixelRatio, with the ratio capped. */
export function backingSize(cssW: number, cssH: number, dpr: number, maxDpr = 2): [number, number] {
  const r = Math.min(Math.max(dpr, 1), maxDpr)
  return [Math.max(1, Math.round(cssW * r)), Math.max(1, Math.round(cssH * r))]
}
