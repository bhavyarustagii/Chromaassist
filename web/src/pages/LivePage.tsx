import { useEffect, useMemo, useRef, useState } from 'react'
import { WebcamSource } from '../camera/CameraSource'
import ControlsPanel, { type ControlsState } from '../components/ControlsPanel'
import GlassPanel from '../components/GlassPanel'
import LiveStage from '../components/LiveStage'
import StatusBar from '../components/StatusBar'
import { shaderParams } from '../core/Recolourer'
import { TYPE_LABELS } from '../core/labels'
import { toggleOriginal } from '../core/splitToggle'
import { useCamera } from '../hooks/useCamera'
import { useStoredProfile } from '../hooks/useProfile'
import { isWebGLSupported, type RenderUniforms } from '../render/VideoRenderer'

export default function LivePage() {
  const source = useMemo(() => new WebcamSource(), [])
  const camera = useCamera(source)
  const [mirror, setMirror] = useState(true)
  const [fps, setFps] = useState(0)
  const [webgl] = useState(() => isWebGLSupported())
  const [controls, setControls] = useState<ControlsState>({
    type: 'deutan',
    severity: 0.7,
    strength: 1,
    split: 0.5,
    simulateView: false,
  })
  const previousSplit = useRef(0.5)
  const { profile: stored } = useStoredProfile()
  const [appliedProfile, setAppliedProfile] = useState<string | null>(null)

  // When a saved profile arrives, use it once as the starting type and severity.
  if (stored && appliedProfile !== stored.savedAt) {
    setAppliedProfile(stored.savedAt)
    setControls((c) => ({ ...c, type: stored.type, severity: stored.severity }))
  }

  const uniforms = useMemo<RenderUniforms>(() => {
    const p = shaderParams({ type: controls.type, severity: controls.severity, strength: controls.strength })
    return { ...p, split: controls.split, simulateView: controls.simulateView }
  }, [controls])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'o' || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target
      if (t instanceof HTMLInputElement && t.type === 'text') return
      setControls((c) => {
        const next = toggleOriginal({ split: c.split, previous: previousSplit.current })
        previousSplit.current = next.previous
        return { ...c, split: next.split }
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const streaming = camera.state === 'streaming'
  const isFailure = camera.state === 'denied' || camera.state === 'no-camera' || camera.state === 'error'
  const profileLabel =
    controls.type === 'normal'
      ? 'Normal (no change)'
      : `${TYPE_LABELS[controls.type].split(' ')[0]}, severity ${controls.severity.toFixed(2)}, strength ${controls.strength.toFixed(2)}`
  const profileSource = stored ? (stored.method === 'calibration' ? ' (from calibration)' : ' (saved)') : ' (set by hand)'

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-8">
      <h1 className="text-4xl md:text-5xl">Live view</h1>
      <p className="mt-2 max-w-prose text-muted">
        Assistive tool only, not a medical device or diagnosis. Video stays on this device.
      </p>

      <div className="mt-6 grid grid-cols-12 gap-6">
        <div className="col-span-12 space-y-4 lg:col-span-8">
          <div className="relative">
            {webgl ? (
              <LiveStage stream={camera.stream} mirror={mirror} uniforms={uniforms} onFps={setFps} />
            ) : (
              <p role="alert" className="glass p-6">
                WebGL is not available in this browser. Use current Chrome or Edge with hardware acceleration turned on.
              </p>
            )}
            {webgl && !streaming && (
              <div className="absolute inset-0 grid place-items-center p-4">
                <GlassPanel className="max-w-md p-6 text-center">
                  <p role={isFailure ? 'alert' : undefined}>{camera.message}</p>
                  <button
                    type="button"
                    className="btn btn-primary mt-4"
                    disabled={camera.state === 'requesting'}
                    onClick={() => void camera.start(camera.deviceId)}
                  >
                    Start camera
                  </button>
                  {camera.errorName && camera.state === 'error' && (
                    <p className="mt-3 text-sm text-muted">Technical detail: {camera.errorName}</p>
                  )}
                </GlassPanel>
              </div>
            )}
          </div>
          <StatusBar state={camera.state} fps={fps} profile={profileLabel + profileSource} />
        </div>

        <aside aria-label="Controls" className="col-span-12 space-y-4 lg:col-span-4">
          <GlassPanel className="p-5">
            <h2 className="text-xl">Camera</h2>
            <div className="mt-3 space-y-3">
              <label className="flex flex-col gap-1 text-sm">
                Device
                <select
                  className="field"
                  value={camera.deviceId ?? ''}
                  onChange={(e) => void camera.selectDevice(e.target.value)}
                  disabled={camera.devices.length === 0}
                >
                  {camera.devices.length === 0 && <option value="">Default camera</option>}
                  {camera.devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>{d.label}</option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
                Mirror the view (selfie)
              </label>
              {streaming && (
                <button type="button" className="btn btn-secondary" onClick={camera.stop}>Stop camera</button>
              )}
            </div>
          </GlassPanel>
          <ControlsPanel value={controls} onChange={setControls} />
        </aside>
      </div>
    </div>
  )
}
