import { VideoSampler } from './VideoSampler'

function fakeVideo(over: { readyState?: number; w?: number; h?: number } = {}): HTMLVideoElement {
  const v = document.createElement('video')
  Object.defineProperty(v, 'readyState', { value: over.readyState ?? 4 })
  Object.defineProperty(v, 'videoWidth', { value: over.w ?? 1000 })
  Object.defineProperty(v, 'videoHeight', { value: over.h ?? 500 })
  return v
}

function fakeCtx(pixels: number[][]) {
  const data = new Uint8ClampedArray(pixels.flatMap((p) => [p[0], p[1], p[2], 255]))
  return { drawImage: vi.fn(), getImageData: vi.fn(() => ({ data })) }
}

afterEach(() => vi.restoreAllMocks())

describe('VideoSampler', () => {
  it('crops around the point from the ORIGINAL video and returns the median colour', () => {
    const ctx = fakeCtx([[10, 20, 30], [200, 0, 0], [200, 0, 0], [250, 90, 90], [200, 0, 0]])
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    const video = fakeVideo()
    const rgb = new VideoSampler(video, 8, 0.04).sample(0.5, 0.5)
    expect(rgb).toEqual([200, 0, 0])
    // crop = 4% of the shorter side (500) = 20px, centred on (500, 250)
    expect(ctx.drawImage).toHaveBeenCalledWith(video, 490, 240, 20, 20, 0, 0, 8, 8)
  })

  it('clamps the crop inside the frame at the edges', () => {
    const ctx = fakeCtx([[1, 2, 3]])
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    const s = new VideoSampler(fakeVideo(), 8, 0.04)
    s.sample(0, 0)
    expect(ctx.drawImage).toHaveBeenLastCalledWith(expect.anything(), 0, 0, 20, 20, 0, 0, 8, 8)
    s.sample(1, 1)
    expect(ctx.drawImage).toHaveBeenLastCalledWith(expect.anything(), 980, 480, 20, 20, 0, 0, 8, 8)
  })

  it('never uses a crop smaller than 2 pixels', () => {
    const ctx = fakeCtx([[1, 2, 3]])
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    new VideoSampler(fakeVideo({ w: 40, h: 40 }), 8, 0.01).sample(0.5, 0.5)
    expect(ctx.drawImage.mock.calls[0][3]).toBe(2)
  })

  it('returns null before the video has a frame', () => {
    const ctx = fakeCtx([[1, 2, 3]])
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    expect(new VideoSampler(fakeVideo({ readyState: 0 })).sample(0.5, 0.5)).toBeNull()
    expect(new VideoSampler(fakeVideo({ w: 0, h: 0 })).sample(0.5, 0.5)).toBeNull()
    expect(ctx.drawImage).not.toHaveBeenCalled()
  })

  it('returns null when there is no 2D context', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(new VideoSampler(fakeVideo()).sample(0.5, 0.5)).toBeNull()
  })

  it('returns null instead of throwing when the frame cannot be read', () => {
    const ctx = { drawImage: vi.fn(() => { throw new Error('tainted') }), getImageData: vi.fn() }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    expect(new VideoSampler(fakeVideo()).sample(0.5, 0.5)).toBeNull()
  })
})
