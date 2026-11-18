import { LIGHTING_LIMITS, NEUTRAL_LIGHTING, isNeutral, type Lighting } from '../core/lighting'
import GlassPanel from './GlassPanel'

export interface LightingState extends Lighting {
  auto: boolean
}

export const NEUTRAL_LIGHTING_STATE: LightingState = { ...NEUTRAL_LIGHTING, auto: false }

interface Props {
  value: LightingState
  onChange: (next: LightingState) => void
}

export default function LightingPanel({ value, onChange }: Props) {
  const { exposure, contrast } = LIGHTING_LIMITS
  return (
    <GlassPanel className="p-5">
      <section aria-labelledby="lighting-title" className="space-y-3">
        <h2 id="lighting-title" className="text-xl">Lighting</h2>
        <p className="text-sm text-muted">
          Brighten a dim room or flatten glare. This changes the picture and the colour names, never the camera.
        </p>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={value.auto} onChange={(e) => onChange({ ...value, auto: e.target.checked })} />
          Auto brightness
        </label>
        <div>
          <label htmlFor="exposure" className="flex justify-between gap-3 text-sm">
            <span>Brightness</span>
            <span className="tabular-nums text-muted">{value.exposure > 0 ? '+' : ''}{value.exposure.toFixed(2)} stops</span>
          </label>
          <input
            id="exposure"
            type="range"
            min={exposure.min}
            max={exposure.max}
            step={exposure.step}
            value={value.exposure}
            disabled={value.auto}
            onChange={(e) => onChange({ ...value, exposure: Number(e.target.value) })}
          />
        </div>
        <div>
          <label htmlFor="contrast" className="flex justify-between gap-3 text-sm">
            <span>Contrast</span>
            <span className="tabular-nums text-muted">{value.contrast.toFixed(2)}</span>
          </label>
          <input
            id="contrast"
            type="range"
            min={contrast.min}
            max={contrast.max}
            step={contrast.step}
            value={value.contrast}
            onChange={(e) => onChange({ ...value, contrast: Number(e.target.value) })}
          />
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={isNeutral(value) && !value.auto}
          onClick={() => onChange(NEUTRAL_LIGHTING_STATE)}
        >
          Reset lighting
        </button>
      </section>
    </GlassPanel>
  )
}
