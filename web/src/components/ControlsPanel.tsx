import type { CvdType } from '../core/Recolourer'
import { TYPE_LABELS } from '../core/labels'
import GlassPanel from './GlassPanel'

export interface ControlsState {
  type: CvdType
  severity: number
  strength: number
  split: number
  simulateView: boolean
}

interface Props {
  value: ControlsState
  onChange: (next: ControlsState) => void
}

function Slider({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className="flex justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted">{value.toFixed(2)}</span>
      </label>
      <input id={id} type="range" min={0} max={1} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

export default function ControlsPanel({ value, onChange }: Props) {
  const set = <K extends keyof ControlsState>(key: K, v: ControlsState[K]) => onChange({ ...value, [key]: v })
  return (
    <GlassPanel className="p-5">
      <section aria-labelledby="recolour-title" className="space-y-3">
        <h2 id="recolour-title" className="text-xl">Recolouring</h2>
        <label className="flex flex-col gap-1 text-sm">
          Deficiency type
          <select className="field" value={value.type} onChange={(e) => set('type', e.target.value as CvdType)}>
            {(Object.keys(TYPE_LABELS) as CvdType[]).map((t) => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </select>
        </label>
        <Slider id="severity" label="Severity" value={value.severity} onChange={(v) => set('severity', v)} />
        <Slider id="strength" label="Correction strength" value={value.strength} onChange={(v) => set('strength', v)} />
        <Slider id="split" label="Split: left original, right recoloured" value={value.split} onChange={(v) => set('split', v)} />
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={value.simulateView} onChange={(e) => set('simulateView', e.target.checked)} />
          Simulate view: show both sides as someone with this deficiency would see them
        </label>
        <p className="text-sm text-muted">
          Press <kbd className="rounded border border-white/40 px-1.5">O</kbd> to switch between original and recoloured.
        </p>
      </section>
    </GlassPanel>
  )
}
