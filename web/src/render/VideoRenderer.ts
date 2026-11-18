import { IDENTITY, type Mat3 } from '../core/Recolourer'
import { FpsMeter } from './FpsMeter'
import { NEUTRAL_LIGHTING } from '../core/lighting'
import { backingSize, capRenderSize, containScale } from './geometry'
import { FRAGMENT_SRC, VERTEX_SRC } from './shaders'

export interface RenderUniforms {
  sim: Mat3
  shift: Mat3
  strength: number
  /** 0..1 across the displayed video: left of it ORIGINAL, right CORRECTED. */
  split: number
  simulateView: boolean
  /** Lighting adjustment in stops (0 = unchanged). */
  exposure: number
  /** Contrast around mid-grey (1 = unchanged). */
  contrast: number
}

export const DEFAULT_UNIFORMS: RenderUniforms = {
  sim: IDENTITY,
  shift: IDENTITY,
  strength: 0,
  split: 0,
  simulateView: false,
  exposure: NEUTRAL_LIGHTING.exposure,
  contrast: NEUTRAL_LIGHTING.contrast,
}

/** GLSL mat3 is column-major: transpose a row-major matrix. */
export function toColumnMajor(m: Mat3): number[] {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
}

interface GlResources {
  program: WebGLProgram
  texture: WebGLTexture
  buffer: WebGLBuffer
  uScale: WebGLUniformLocation | null
  uMirror: WebGLUniformLocation | null
  uSim: WebGLUniformLocation | null
  uShift: WebGLUniformLocation | null
  uStrength: WebGLUniformLocation | null
  uSplit: WebGLUniformLocation | null
  uSimulateView: WebGLUniformLocation | null
  uLightOn: WebGLUniformLocation | null
  uLight: WebGLUniformLocation | null
}

/** Per-frame data precomputed once when uniforms change, so drawing allocates nothing. */
interface PreparedUniforms {
  sim: Float32Array
  shift: Float32Array
  strength: number
  split: number
  simulateView: boolean
  lightOn: boolean
  gain: number
  contrast: number
}

function prepare(u: RenderUniforms): PreparedUniforms {
  return {
    sim: new Float32Array(toColumnMajor(u.sim)),
    shift: new Float32Array(toColumnMajor(u.shift)),
    strength: u.strength,
    split: u.split,
    simulateView: u.simulateView,
    lightOn: u.exposure !== 0 || u.contrast !== 1,
    gain: Math.pow(2, u.exposure),
    contrast: u.contrast,
  }
}

export function isWebGLSupported(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl') !== null
  } catch {
    return false
  }
}

/** Plain-TS WebGL renderer: uploads each video frame as a texture and draws a full-screen quad. */
export class VideoRenderer {
  readonly fps = new FpsMeter()
  private readonly canvas: HTMLCanvasElement
  private readonly video: HTMLVideoElement
  private gl: WebGLRenderingContext | null = null
  private res: GlResources | null = null
  private running = false
  private contextLost = false
  private rafId = 0
  private vfcId = 0
  private mirror = true
  private uniforms: PreparedUniforms = prepare(DEFAULT_UNIFORMS)
  private dirty = true
  /** currentTime of the frame now in the texture, and the texture size, to skip needless uploads. */
  private uploadedTime = -1
  private texW = 0
  private texH = 0
  private observer: ResizeObserver | null = null

  constructor(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
    this.canvas = canvas
    this.video = video
    this.initGl()
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => {
        this.dirty = true
        this.draw()
      })
      this.observer.observe(canvas)
    }
  }

  setMirror(mirror: boolean): void {
    this.mirror = mirror
    this.dirty = true
    this.draw()
  }

  setUniforms(uniforms: RenderUniforms): void {
    this.uniforms = prepare(uniforms)
    this.dirty = true
    this.draw()
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.schedule()
  }

  stop(): void {
    this.running = false
    this.cancel()
  }

  dispose(): void {
    this.stop()
    this.observer?.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.releaseGl()
  }

  private initGl(): void {
    const gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL is not supported')
    const program = gl.createProgram()
    const texture = gl.createTexture()
    const buffer = gl.createBuffer()
    if (!program || !texture || !buffer) throw new Error('Could not allocate WebGL resources')

    const compile = (type: number, src: string): WebGLShader => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Could not create shader')
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(`Shader compile error: ${gl.getShaderInfoLog(shader) ?? 'unknown'}`)
      }
      return shader
    }
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SRC))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SRC))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(program) ?? 'unknown'}`)
    }
    gl.useProgram(program)

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0)

    this.gl = gl
    this.res = {
      program,
      texture,
      buffer,
      uScale: gl.getUniformLocation(program, 'uScale'),
      uMirror: gl.getUniformLocation(program, 'uMirror'),
      uSim: gl.getUniformLocation(program, 'uSim'),
      uShift: gl.getUniformLocation(program, 'uShift'),
      uStrength: gl.getUniformLocation(program, 'uStrength'),
      uSplit: gl.getUniformLocation(program, 'uSplit'),
      uSimulateView: gl.getUniformLocation(program, 'uSimulateView'),
      uLightOn: gl.getUniformLocation(program, 'uLightOn'),
      uLight: gl.getUniformLocation(program, 'uLight'),
    }
    this.uploadedTime = -1
    this.texW = 0
    this.texH = 0
    this.dirty = true
  }

  private releaseGl(): void {
    const { gl, res } = this
    if (gl && res && !gl.isContextLost()) {
      gl.deleteProgram(res.program)
      gl.deleteTexture(res.texture)
      gl.deleteBuffer(res.buffer)
    }
    this.gl = null
    this.res = null
  }

  private readonly onLost = (e: Event): void => {
    e.preventDefault() // required so the browser may restore the context
    this.contextLost = true
    this.cancel()
    this.gl = null
    this.res = null
  }

  private readonly onRestored = (): void => {
    this.contextLost = false
    this.initGl()
    if (this.running) this.schedule()
  }

  private schedule(): void {
    if (!this.running || this.contextLost) return
    if ('requestVideoFrameCallback' in this.video) {
      this.vfcId = this.video.requestVideoFrameCallback(this.tick)
    } else {
      this.rafId = requestAnimationFrame(this.tick)
    }
  }

  private cancel(): void {
    if (this.vfcId && 'cancelVideoFrameCallback' in this.video) this.video.cancelVideoFrameCallback(this.vfcId)
    if (this.rafId) cancelAnimationFrame(this.rafId)
    this.vfcId = 0
    this.rafId = 0
  }

  private readonly tick = (now: number): void => {
    // Count only frames that carried a new picture, so the FPS figure is real video frames per second.
    if (this.draw()) this.fps.tick(now)
    this.schedule()
  }

  /**
   * Draws if there is something new (a new video frame or changed settings).
   * Returns true when a NEW video frame was uploaded.
   */
  private draw(): boolean {
    const { gl, res, video, canvas } = this
    if (!gl || !res || this.contextLost) return false
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) return false

    const newFrame = video.currentTime !== this.uploadedTime || this.texW !== video.videoWidth || this.texH !== video.videoHeight
    if (!newFrame && !this.dirty) return false

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    const [bw, bh] = backingSize(canvas.clientWidth, canvas.clientHeight, dpr, 2)
    // Never draw more pixels than the camera supplied.
    const [w, h] = capRenderSize(bw, bh, video.videoWidth, video.videoHeight)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.clearColor(0.043, 0.051, 0.063, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, res.texture)
    if (newFrame) {
      if (this.texW !== video.videoWidth || this.texH !== video.videoHeight) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
        this.texW = video.videoWidth
        this.texH = video.videoHeight
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video)
      }
      this.uploadedTime = video.currentTime
    }

    const [sx, sy] = containScale(video.videoWidth, video.videoHeight, w, h)
    gl.uniform2f(res.uScale, sx, sy)
    gl.uniform1f(res.uMirror, this.mirror ? 1 : 0)
    const u = this.uniforms
    gl.uniformMatrix3fv(res.uSim, false, u.sim)
    gl.uniformMatrix3fv(res.uShift, false, u.shift)
    gl.uniform1f(res.uStrength, u.strength)
    gl.uniform1f(res.uSplit, u.split)
    gl.uniform1i(res.uSimulateView, u.simulateView ? 1 : 0)
    gl.uniform1i(res.uLightOn, u.lightOn ? 1 : 0)
    gl.uniform2f(res.uLight, u.gain, u.contrast)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    this.dirty = false
    return newFrame
  }
}
