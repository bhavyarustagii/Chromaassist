import { useEffect, useMemo, useRef, useState } from 'react'
import { WebcamSource } from '../camera/CameraSource'
import { useCamera } from '../hooks/useCamera'
import { isWebGLSupported, VideoRenderer } from '../render/VideoRenderer'

function Stage({ stream, mirror, onFps }: { stream: MediaStream | null; mirror: boolean; onFps: (v: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const rendererRef = useRef<VideoRenderer | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    const renderer = new VideoRenderer(canvas, video)
    rendererRef.current = renderer
    renderer.start()
    const timer = window.setInterval(() => onFps(renderer.fps.value), 500)
    return () => {
      window.clearInterval(timer)
      renderer.dispose()
      rendererRef.current = null
    }
  }, [onFps])

  useEffect(() => {
    rendererRef.current?.setMirror(mirror)
  }, [mirror])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = stream
    if (stream) void video.play().catch(() => undefined)
  }, [stream])

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      <canvas ref={canvasRef} className="h-full w-full" aria-label="Live camera view" role="img" />
      {/* Off-screen (not display:none) so browsers keep decoding frames. */}
      <video ref={videoRef} muted playsInline className="pointer-events-none absolute h-px w-px opacity-0" />
    </div>
  )
}

export default function LivePage() {
  const source = useMemo(() => new WebcamSource(), [])
  const camera = useCamera(source)
  const [mirror, setMirror] = useState(true)
  const [fps, setFps] = useState(0)
  const [webgl] = useState(() => isWebGLSupported())

  const streaming = camera.state === 'streaming'

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4">
      <h1 className="text-2xl font-semibold">Live view</h1>
      <p className="text-sm text-neutral-400">
        Assistive tool only. Not a medical device or diagnosis. Video never leaves this device.
      </p>

      {webgl ? (
        <Stage stream={camera.stream} mirror={mirror} onFps={setFps} />
      ) : (
        <p role="alert" className="rounded-lg border border-red-400 p-3">
          WebGL is not available in this browser. Try current Chrome or Edge with hardware acceleration on.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {streaming ? (
          <button type="button" onClick={camera.stop} className="min-h-11 rounded-lg border border-neutral-500 px-4">
            Stop camera
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void camera.start(camera.deviceId)}
            disabled={camera.state === 'requesting'}
            className="min-h-11 rounded-lg bg-sky-500 px-4 font-medium text-black disabled:opacity-60"
          >
            Start camera
          </button>
        )}

        <label className="flex items-center gap-2">
          <span className="text-sm">Camera</span>
          <select
            className="min-h-11 rounded-lg border border-neutral-600 bg-neutral-900 px-2"
            value={camera.deviceId ?? ''}
            onChange={(e) => void camera.selectDevice(e.target.value)}
            disabled={camera.devices.length === 0}
          >
            {camera.devices.length === 0 && <option value="">Default</option>}
            {camera.devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
          <span className="text-sm">Mirror (selfie view)</span>
        </label>

        <span className="ml-auto font-mono text-sm" aria-live="off">
          {streaming ? `${fps.toFixed(0)} FPS` : '-- FPS'}
        </span>
      </div>

      <p role="status" aria-live="polite" className="text-sm">
        {camera.message}
        {camera.errorName && camera.state === 'error' ? ` (${camera.errorName})` : ''}
      </p>
    </main>
  )
}
