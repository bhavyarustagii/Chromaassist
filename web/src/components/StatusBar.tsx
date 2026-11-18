import type { CameraState } from '../hooks/useCamera'
import GlassPanel from './GlassPanel'

const STATE_LABEL: Record<CameraState, string> = {
  idle: 'Off',
  requesting: 'Waiting for permission',
  streaming: 'Streaming',
  denied: 'Permission blocked',
  'no-camera': 'No camera found',
  error: 'Error',
}

interface Props {
  state: CameraState
  fps: number
  profile: string
}

export default function StatusBar({ state, fps, profile }: Props) {
  return (
    <GlassPanel className="px-5 py-3">
      <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
        <div className="flex gap-2" role="status" aria-live="polite">
          <dt className="text-muted">Camera</dt>
          <dd>{STATE_LABEL[state]}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted">Frame rate</dt>
          <dd className="tabular-nums">{state === 'streaming' ? `${Math.round(fps)} FPS` : 'Not running'}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted">Profile</dt>
          <dd>{profile}</dd>
        </div>
      </dl>
    </GlassPanel>
  )
}
