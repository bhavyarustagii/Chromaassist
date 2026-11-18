import { IDENTITY } from '../core/Recolourer'
import { DEFAULT_UNIFORMS, VideoRenderer, isWebGLSupported, toColumnMajor, type RenderUniforms } from './VideoRenderer'

type Fn = ReturnType<typeof vi.fn>
interface FakeGl {
  gl: WebGLRenderingContext
  fn: (name: string) => Fn
  uniformCalls: (name: string, loc: string) => unknown[][]
}

function makeGl(overrides: Record<string, (...a: never[]) => unknown> = {}): FakeGl {
  const spies: Record<string, Fn> = {}
  const defaults: Record<string, (...a: never[]) => unknown> = {
    createShader: () => ({}),
    createProgram: () => ({}),
    createTexture: () => ({}),
    createBuffer: () => ({}),
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getShaderInfoLog: () => 'bad shader',
    getProgramInfoLog: () => 'bad link',
    getAttribLocation: () => 0,
    getUniformLocation: ((_p: unknown, name: string) => ({ name })) as (...a: never[]) => unknown,
    isContextLost: () => false,
  }
  const impl = { ...defaults, ...overrides }
  const fn = (name: string): Fn => (spies[name] ??= vi.fn(impl[name]))
  const gl = new Proxy({} as Record<string, unknown>, {
    get(_t, prop: string) {
      if (/^[A-Z0-9_]+$/.test(prop)) return prop.length // any stable number
      return fn(prop)
    },
  }) as unknown as WebGLRenderingContext
  const uniformCalls = (name: string, loc: string) =>
    fn(name).mock.calls.filter((c) => (c[0] as { name?: string } | undefined)?.name === loc)
  return { gl, fn, uniformCalls }
}

interface Rig {
  canvas: HTMLCanvasElement
  video: HTMLVideoElement
  setTime: (t: number) => void
  frameCallbacks: Array<(now: number) => void>
  cancelVfc: Fn
}

function makeRig(opts: { cssW?: number; cssH?: number; vw?: number; vh?: number; readyState?: number; vfc?: boolean } = {}): Rig {
  const canvas = document.createElement('canvas')
  Object.defineProperty(canvas, 'clientWidth', { value: opts.cssW ?? 640, configurable: true })
  Object.defineProperty(canvas, 'clientHeight', { value: opts.cssH ?? 360, configurable: true })
  const video = document.createElement('video')
  let time = 1
  Object.defineProperty(video, 'readyState', { value: opts.readyState ?? 4, configurable: true })
  Object.defineProperty(video, 'videoWidth', { value: opts.vw ?? 1280, configurable: true })
  Object.defineProperty(video, 'videoHeight', { value: opts.vh ?? 720, configurable: true })
  Object.defineProperty(video, 'currentTime', { get: () => time, configurable: true })
  const frameCallbacks: Array<(now: number) => void> = []
  const cancelVfc = vi.fn()
  if (opts.vfc !== false) {
    Object.assign(video, {
      requestVideoFrameCallback: vi.fn((cb: (now: number) => void) => {
        frameCallbacks.push(cb)
        return frameCallbacks.length
      }),
      cancelVideoFrameCallback: cancelVfc,
    })
  }
  return { canvas, video, setTime: (t) => (time = t), frameCallbacks, cancelVfc }
}

function attach(rig: Rig, gl: WebGLRenderingContext | null) {
  rig.canvas.getContext = vi.fn(() => gl) as unknown as HTMLCanvasElement['getContext']
}

const U = (over: Partial<RenderUniforms> = {}): RenderUniforms => ({ ...DEFAULT_UNIFORMS, ...over })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('toColumnMajor', () => {
  it('transposes a row-major 3x3', () => {
    expect(toColumnMajor([1, 2, 3, 4, 5, 6, 7, 8, 9])).toEqual([1, 4, 7, 2, 5, 8, 3, 6, 9])
    expect(toColumnMajor(IDENTITY)).toEqual([...IDENTITY])
  })
})

describe('isWebGLSupported', () => {
  it('is true when a context is available, false when not or when it throws', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    spy.mockReturnValueOnce({} as never)
    expect(isWebGLSupported()).toBe(true)
    spy.mockReturnValueOnce(null)
    expect(isWebGLSupported()).toBe(false)
    spy.mockImplementationOnce(() => {
      throw new Error('boom')
    })
    expect(isWebGLSupported()).toBe(false)
  })
})

describe('VideoRenderer set-up', () => {
  it('compiles both shaders, links, and asks for a webgl context', () => {
    const rig = makeRig()
    const g = makeGl()
    attach(rig, g.gl)
    new VideoRenderer(rig.canvas, rig.video)
    expect(rig.canvas.getContext).toHaveBeenCalledWith('webgl', expect.objectContaining({ antialias: false }))
    expect(g.fn('compileShader')).toHaveBeenCalledTimes(2)
    expect(g.fn('linkProgram')).toHaveBeenCalledTimes(1)
  })
  it('throws a clear error without WebGL', () => {
    const rig = makeRig()
    attach(rig, null)
    expect(() => new VideoRenderer(rig.canvas, rig.video)).toThrow('WebGL is not supported')
  })
  it('throws the compiler message when a shader fails', () => {
    const rig = makeRig()
    attach(rig, makeGl({ getShaderParameter: () => false }).gl)
    expect(() => new VideoRenderer(rig.canvas, rig.video)).toThrow(/Shader compile error: bad shader/)
  })
  it('throws when the program fails to link', () => {
    const rig = makeRig()
    attach(rig, makeGl({ getProgramParameter: () => false }).gl)
    expect(() => new VideoRenderer(rig.canvas, rig.video)).toThrow(/Program link error: bad link/)
  })
  it('throws when resources cannot be allocated', () => {
    const rig = makeRig()
    attach(rig, makeGl({ createTexture: () => null }).gl)
    expect(() => new VideoRenderer(rig.canvas, rig.video)).toThrow(/WebGL resources/)
  })
  it('throws when a shader object cannot be created', () => {
    const rig = makeRig()
    attach(rig, makeGl({ createShader: () => null }).gl)
    expect(() => new VideoRenderer(rig.canvas, rig.video)).toThrow(/create shader/)
  })
})

describe('VideoRenderer drawing', () => {
  function setup(opts: Parameters<typeof makeRig>[0] = {}) {
    const rig = makeRig(opts)
    const g = makeGl()
    attach(rig, g.gl)
    const r = new VideoRenderer(rig.canvas, rig.video)
    return { rig, g, r }
  }

  it('uploads the first frame with texImage2D and draws a quad', () => {
    const { g, r } = setup()
    r.setUniforms(U())
    expect(g.fn('texImage2D')).toHaveBeenCalledTimes(1)
    expect(g.fn('texSubImage2D')).not.toHaveBeenCalled()
    expect(g.fn('drawArrays')).toHaveBeenCalledTimes(1)
  })

  it('does not upload the texture again when only settings change', () => {
    const { g, r } = setup()
    r.setUniforms(U())
    r.setMirror(false)
    r.setUniforms(U({ split: 0.3 }))
    expect(g.fn('texImage2D')).toHaveBeenCalledTimes(1)
    expect(g.fn('texSubImage2D')).not.toHaveBeenCalled()
    expect(g.fn('drawArrays')).toHaveBeenCalledTimes(3)
    expect(g.uniformCalls('uniform1f', 'uMirror').map((c) => c[1])).toEqual([1, 0, 0])
  })

  it('uses texSubImage2D for later frames of the same size', () => {
    const { rig, g, r } = setup()
    r.start()
    rig.frameCallbacks[0](0)
    rig.setTime(2)
    rig.frameCallbacks[1](33)
    expect(g.fn('texImage2D')).toHaveBeenCalledTimes(1)
    expect(g.fn('texSubImage2D')).toHaveBeenCalledTimes(1)
  })

  it('reallocates the texture when the video size changes', () => {
    const { rig, g, r } = setup()
    r.setUniforms(U())
    Object.defineProperty(rig.video, 'videoWidth', { value: 640, configurable: true })
    Object.defineProperty(rig.video, 'videoHeight', { value: 360, configurable: true })
    r.setUniforms(U({ split: 0.1 }))
    expect(g.fn('texImage2D')).toHaveBeenCalledTimes(2)
  })

  it('skips drawing when nothing is new, and counts only real new frames for FPS', () => {
    const { rig, g, r } = setup()
    r.start()
    rig.frameCallbacks[0](0) // frame 1: draws
    rig.frameCallbacks[1](10) // same currentTime, nothing changed: no draw
    expect(g.fn('drawArrays')).toHaveBeenCalledTimes(1)
    rig.setTime(2)
    rig.frameCallbacks[2](1000 / 30)
    rig.setTime(3)
    rig.frameCallbacks[3](2000 / 30)
    expect(g.fn('drawArrays')).toHaveBeenCalledTimes(3)
    expect(r.fps.value).toBeCloseTo(30, 0)
  })

  it('sends neutral lighting by default and the right gain and contrast when set', () => {
    const { g, r } = setup()
    r.setUniforms(U())
    expect(g.uniformCalls('uniform1i', 'uLightOn').pop()?.[1]).toBe(0)
    r.setUniforms(U({ exposure: 1, contrast: 1.2 }))
    expect(g.uniformCalls('uniform1i', 'uLightOn').pop()?.[1]).toBe(1)
    const light = g.uniformCalls('uniform2f', 'uLight').pop()!
    expect(light[1]).toBe(2)
    expect(light[2]).toBe(1.2)
  })

  it('sends matrices, strength, split and the simulate flag', () => {
    const { g, r } = setup()
    r.setUniforms(U({ strength: 0.6, split: 0.4, simulateView: true }))
    expect(g.uniformCalls('uniform1f', 'uStrength').pop()?.[1]).toBeCloseTo(0.6)
    expect(g.uniformCalls('uniform1f', 'uSplit').pop()?.[1]).toBeCloseTo(0.4)
    expect(g.uniformCalls('uniform1i', 'uSimulateView').pop()?.[1]).toBe(1)
    const sim = g.uniformCalls('uniformMatrix3fv', 'uSim').pop()!
    expect(Array.from(sim[2] as Float32Array)).toEqual([...IDENTITY])
  })

  it('never renders more pixels than the camera supplied', () => {
    const { rig, r } = setup({ cssW: 2000, cssH: 1124 })
    r.setUniforms(U())
    expect(rig.canvas.width).toBeLessThanOrEqual(1282)
    expect(rig.canvas.height).toBeLessThanOrEqual(721)
  })

  it('draws nothing before the video has a frame', () => {
    const { g, r } = setup({ readyState: 0 })
    r.setUniforms(U())
    expect(g.fn('drawArrays')).not.toHaveBeenCalled()
    const noSize = setup({ vw: 0, vh: 0 })
    noSize.r.setUniforms(U())
    expect(noSize.g.fn('drawArrays')).not.toHaveBeenCalled()
  })

  it('redraws when the canvas is resized', () => {
    let resize: () => void = () => undefined
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          resize = cb
        }
        observe = vi.fn()
        disconnect = vi.fn()
      },
    )
    const { g, r } = setup()
    r.setUniforms(U())
    const before = g.fn('drawArrays').mock.calls.length
    resize()
    expect(g.fn('drawArrays').mock.calls.length).toBe(before + 1)
  })
})

describe('VideoRenderer scheduling and lifecycle', () => {
  it('schedules once, and stop cancels the pending callback', () => {
    const rig = makeRig()
    attach(rig, makeGl().gl)
    const r = new VideoRenderer(rig.canvas, rig.video)
    r.start()
    r.start()
    expect(rig.frameCallbacks.length).toBe(1)
    r.stop()
    expect(rig.cancelVfc).toHaveBeenCalled()
  })

  it('falls back to requestAnimationFrame when the video has no frame callback', () => {
    const rig = makeRig({ vfc: false })
    const g = makeGl()
    attach(rig, g.gl)
    const raf = vi.fn((cb: FrameRequestCallback) => {
      void cb
      return 7
    })
    const caf = vi.fn()
    vi.stubGlobal('requestAnimationFrame', raf)
    vi.stubGlobal('cancelAnimationFrame', caf)
    const r = new VideoRenderer(rig.canvas, rig.video)
    r.start()
    expect(raf).toHaveBeenCalledTimes(1)
    const tick = raf.mock.calls[0][0]
    tick(0)
    expect(g.fn('drawArrays')).toHaveBeenCalledTimes(1)
    r.stop()
    expect(caf).toHaveBeenCalledWith(7)
  })

  it('survives losing and regaining the context', () => {
    const rig = makeRig()
    const g = makeGl()
    attach(rig, g.gl)
    const r = new VideoRenderer(rig.canvas, rig.video)
    r.start()
    const lost = new Event('webglcontextlost', { cancelable: true })
    rig.canvas.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(true)
    r.setUniforms(U())
    expect(g.fn('drawArrays')).not.toHaveBeenCalled()
    const before = rig.frameCallbacks.length
    rig.canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(rig.canvas.getContext).toHaveBeenCalledTimes(2)
    expect(rig.frameCallbacks.length).toBe(before + 1)
    rig.frameCallbacks[rig.frameCallbacks.length - 1](0)
    expect(g.fn('texImage2D')).toHaveBeenCalledTimes(1) // texture re-created after the restore
  })

  it('does not reschedule after restore if it was never started', () => {
    const rig = makeRig()
    attach(rig, makeGl().gl)
    new VideoRenderer(rig.canvas, rig.video)
    rig.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    rig.canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(rig.frameCallbacks.length).toBe(0)
  })

  it('dispose frees GL resources and removes its listeners', () => {
    const rig = makeRig()
    const g = makeGl()
    attach(rig, g.gl)
    const r = new VideoRenderer(rig.canvas, rig.video)
    r.dispose()
    expect(g.fn('deleteProgram')).toHaveBeenCalled()
    expect(g.fn('deleteTexture')).toHaveBeenCalled()
    expect(g.fn('deleteBuffer')).toHaveBeenCalled()
    const lost = new Event('webglcontextlost', { cancelable: true })
    rig.canvas.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(false)
  })

  it('does not delete resources from an already-lost context', () => {
    const rig = makeRig()
    const g = makeGl({ isContextLost: () => true })
    attach(rig, g.gl)
    new VideoRenderer(rig.canvas, rig.video).dispose()
    expect(g.fn('deleteProgram')).not.toHaveBeenCalled()
  })
})
