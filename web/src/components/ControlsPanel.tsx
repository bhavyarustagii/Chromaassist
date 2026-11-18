import type { CvdType } from '../core/Recolourer'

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

const TYPE_LABELS: Record<CvdType, string> = {
  normal: 'Normal (no change)',
  protan: 'Protan (red-weak)',
  deutan: 'Deutan (green-weak)',
  tritan: 'Tritan (blue-weak)',
}

function Slider({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-mono">{value.toFixed(2)}</span>
      </label>
      <input id={id} type="range" min={0} max={1} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-h-11" />
    </div>
  )
}

export default function ControlsPanel({ value, onChange }: Props) {
  const set = <K extends keyof ControlsState>(key: K, v: ControlsState[K]) => onChange({ ...value, [key]: v })
  return (
    <section aria-label="Recolouring controls" className="space-y-3 rounded-xl border border-neutral-700 p-4">
      <label className="flex flex-col gap-1 text-sm">
        Deficiency type
        <select
          className="min-h-11 rounded-lg border border-neutral-600 bg-neutral-900 px-2"
          value={value.type}
          onChange={(e) => set('type', e.target.value as CvdType)}
        >
          {(Object.keys(TYPE_LABELS) as CvdType[]).map((t) => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
      </label>
      <Slider id="severity" label="Severity" value={value.severity} onChange={(v) => set('severity', v)} />
      <Slider id="strength" label="Correction strength" value={value.strength} onChange={(v) => set('strength', v)} />
      <Slider id="split" label="Split (left original, right corrected)" value={value.split} onChange={(v) => set('split', v)} />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={value.simulateView} onChange={(e) => set('simulateView', e.target.checked)} />
        Simulate view (show both sides as a person with this deficiency would see them)
      </label>
      <p className="text-xs text-neutral-400">
        Shortcut: press <kbd className="rounded border border-neutral-600 px-1">O</kbd> to toggle original / corrected.
      </p>
    </section>
  )
}
