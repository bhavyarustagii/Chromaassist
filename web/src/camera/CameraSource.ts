/** Abstraction over "something that gives us a video MediaStream". */
export interface CameraSource {
  start(constraints: MediaStreamConstraints): Promise<MediaStream>
  stop(): void
}

/** Real implementation backed by getUserMedia. */
export class WebcamSource implements CameraSource {
  private stream: MediaStream | null = null

  async start(constraints: MediaStreamConstraints): Promise<MediaStream> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      // Happens on insecure (non-HTTPS, non-localhost) origins or very old browsers.
      throw new DOMException('Camera API unavailable', 'NotSupportedError')
    }
    this.stop()
    this.stream = await navigator.mediaDevices.getUserMedia(constraints)
    return this.stream
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
  }
}

export interface FakeCameraOptions {
  /** If set, start() rejects with a DOMException of this name (e.g. 'NotAllowedError'). */
  failWith?: string
  /** Artificial latency before start() settles. */
  delayMs?: number
}

/** Test double. Records calls and hands out a fake stream with stoppable tracks. */
export class FakeCameraSource implements CameraSource {
  startCount = 0
  stopCount = 0
  trackStopCount = 0
  lastConstraints: MediaStreamConstraints | null = null
  failWith: string | undefined
  private readonly delayMs: number

  constructor(options: FakeCameraOptions = {}) {
    this.failWith = options.failWith
    this.delayMs = options.delayMs ?? 0
  }

  async start(constraints: MediaStreamConstraints): Promise<MediaStream> {
    this.startCount += 1
    this.lastConstraints = constraints
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs))
    if (this.failWith) throw new DOMException('fake failure', this.failWith)
    const track = { stop: () => { this.trackStopCount += 1 } }
    return { getTracks: () => [track] } as unknown as MediaStream
  }

  stop(): void {
    this.stopCount += 1
  }
}
