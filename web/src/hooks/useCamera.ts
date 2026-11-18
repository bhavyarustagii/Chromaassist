import { useCallback, useEffect, useRef, useState } from 'react'
import type { CameraSource } from '../camera/CameraSource'

export type CameraState = 'idle' | 'requesting' | 'streaming' | 'denied' | 'no-camera' | 'error'

export interface VideoDevice {
  deviceId: string
  label: string
}

export const RECOVERY_TEXT: Record<CameraState, string> = {
  idle: 'Camera is off. Press Start camera to begin. Video stays on this device.',
  requesting: 'Waiting for camera permission. Choose Allow in the browser prompt.',
  streaming: 'Camera is on.',
  denied:
    'Camera permission was blocked. Click the camera icon in the address bar, allow access, then press Start camera again.',
  'no-camera': 'No camera was found. Connect one, check it is not disabled, then press Start camera again.',
  error:
    'The camera could not start. It may be in use by another app, or the page may not be served over HTTPS. Close other apps using it and try again.',
}

export function classifyCameraError(err: unknown): Exclude<CameraState, 'idle' | 'requesting' | 'streaming'> {
  const name =
    typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return 'denied'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'no-camera'
    default:
      return 'error'
  }
}

export function buildConstraints(deviceId?: string): MediaStreamConstraints {
  const video: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    // 30 fps is plenty for colour work; asking for 60 only makes the browser decode and upload twice as many frames.
    frameRate: { ideal: 30 },
  }
  if (deviceId) video.deviceId = { exact: deviceId }
  else video.facingMode = 'user'
  return { video, audio: false }
}

export async function listVideoDevices(): Promise<VideoDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return []
  const all = await navigator.mediaDevices.enumerateDevices()
  return all
    .filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }))
}

export interface UseCamera {
  state: CameraState
  message: string
  errorName: string | null
  stream: MediaStream | null
  devices: VideoDevice[]
  deviceId: string | undefined
  start: (deviceId?: string) => Promise<void>
  stop: () => void
  selectDevice: (deviceId: string) => Promise<void>
}

export function useCamera(
  source: CameraSource,
  deviceLister: () => Promise<VideoDevice[]> = listVideoDevices,
): UseCamera {
  const [state, setState] = useState<CameraState>('idle')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [errorName, setErrorName] = useState<string | null>(null)
  const [devices, setDevices] = useState<VideoDevice[]>([])
  const [deviceId, setDeviceId] = useState<string | undefined>(undefined)
  const requestId = useRef(0)
  const mounted = useRef(true)

  const start = useCallback(
    async (id?: string) => {
      const myRequest = ++requestId.current
      setState('requesting')
      setErrorName(null)
      setDeviceId(id)
      try {
        const s = await source.start(buildConstraints(id))
        if (!mounted.current || myRequest !== requestId.current) {
          // Stale or unmounted: release what we just acquired.
          if (!mounted.current) source.stop()
          return
        }
        setStream(s)
        setState('streaming')
        try {
          const list = await deviceLister()
          if (mounted.current && myRequest === requestId.current) setDevices(list)
        } catch {
          /* device list is a nicety; ignore failures */
        }
      } catch (err) {
        if (!mounted.current || myRequest !== requestId.current) return
        setStream(null)
        setState(classifyCameraError(err))
        setErrorName(typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : null)
      }
    },
    [source, deviceLister],
  )

  const stop = useCallback(() => {
    requestId.current += 1
    source.stop()
    setStream(null)
    setState('idle')
  }, [source])

  const selectDevice = useCallback(
    async (id: string) => {
      setDeviceId(id)
      if (state === 'streaming' || state === 'requesting') await start(id)
    },
    [start, state],
  )

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      source.stop() // stops all tracks on unmount
    }
  }, [source])

  return { state, message: RECOVERY_TEXT[state], errorName, stream, devices, deviceId, start, stop, selectDevice }
}
