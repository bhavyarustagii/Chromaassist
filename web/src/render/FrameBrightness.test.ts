import { FrameBrightness } from './FrameBrightness'

function video(readyState = 4, w = 640): HTMLVideoElement {
  const v = document.createElement('video')
  Object.defineProperty(v, 'readyState', { value: readyState })
  Object.defineProperty(v, 'videoWidth', { value: w })
  return v
}

afterEach(() => vi.restoreAllMocks())

describe('FrameBrightness', () => {
  it('draws the whole frame small and returns the mean linear luminance', () => {
    const data = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])
    const ctx = { drawImage: vi.fn(), getImageData: vi.fn(() => ({ data })) }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    const v = video()
    expect(new FrameBrightness(v, 16, 9).measure()).toBeCloseTo(0.5)
    expect(ctx.drawImage).toHaveBeenCalledWith(v, 0, 0, 16, 9)
  })
  it('returns null with no frame, no context, or a read error', () => {
    const ctx = { drawImage: vi.fn(), getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })) }
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    expect(new FrameBrightness(video(0)).measure()).toBeNull()
    expect(new FrameBrightness(video(4, 0)).measure()).toBeNull()
    spy.mockReturnValue(null)
    expect(new FrameBrightness(video()).measure()).toBeNull()
    spy.mockReturnValue({ drawImage: () => { throw new Error('x') }, getImageData: vi.fn() } as never)
    expect(new FrameBrightness(video()).measure()).toBeNull()
  })
})
