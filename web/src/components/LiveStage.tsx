import { useEffect, useRef } from 'react'
import { VideoRenderer, type RenderUniforms } from '../render/VideoRenderer'

interface Props {
  stream: MediaStream | null
  mirror: boolean
  uniforms: RenderUniforms
  onFps: (v: number) => void
}

export default function LiveStage({ stream, mirror, uniforms, onFps }: Props) {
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
    rendererRef.current?.setUniforms(uniforms)
  }, [uniforms])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = stream
    if (stream) void video.play().catch(() => undefined)
  }, [stream])

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-3xl bg-black">
      <canvas ref={canvasRef} className="h-full w-full" role="img" aria-label="Live camera view with recolouring" />
      {/* Off-screen rather than display:none so browsers keep decoding frames. */}
      <video ref={videoRef} muted playsInline className="pointer-events-none absolute h-px w-px opacity-0" />
    </div>
  )
}
