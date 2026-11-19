import { useMemo, useState } from 'react'
import { classifyRgb, rgbToHsv } from '../core/ColourDetector'
import { adjustRgb255, type Lighting } from '../core/lighting'
import { TYPE_LABELS } from '../core/labels'
import type { CvdType } from '../core/Recolourer'
import { hexOf, stageFor, type PixelTrace, type TraceKey } from './pixelTrace'
import { runStaircaseDemo } from './staircaseDemo'

export interface SampleState {
  hex: string
  type: CvdType
  severity: number
  strength: number
  simulate: boolean
  exposure: number
  contrast: number
}

export const INITIAL_SAMPLE: SampleState = { hex: '#c8472a', type: 'deutan', severity: 1, strength: 1, simulate: false, exposure: 0, contrast: 1 }

const PRESETS: { name: string; hex: string }[] = [
  { name: 'Red', hex: '#c8472a' },
  { name: 'Green', hex: '#3f9a4c' },
  { name: 'Orange', hex: '#e08a1e' },
  { name: 'Blue', hex: '#2f6fd0' },
  { name: 'Purple', hex: '#8a4fb0' },
]

const fmt = (v: readonly [number, number, number], digits = 3): string => v.map((n) => n.toFixed(digits)).join(', ')

function Swatch({ colour, label }: { colour: string; label: string }) {
  return <span role="img" aria-label={label} className="inline-block h-5 w-5 rounded border border-white/60 align-middle" style={{ background: colour }} />
}

/** Controls for the pixel that is followed through the shader. */
export function PixelControls({ value, onChange }: { value: SampleState; onChange(next: SampleState): void }) {
  const set = (patch: Partial<SampleState>) => onChange({ ...value, ...patch })
  return (
    <fieldset className="mt-4 grid content-start items-start gap-4 md:grid-cols-2">
      <legend className="mb-2 text-lg font-semibold">Try your own pixel</legend>
      <div className="grid gap-2">
        <label htmlFor="arch-colour">Camera colour</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="arch-colour" type="color" value={value.hex} onChange={(e) => set({ hex: e.target.value })} className="h-11 w-16 cursor-pointer rounded" />
          {PRESETS.map((p) => (
            <button key={p.name} type="button" className="btn btn-secondary" onClick={() => set({ hex: p.hex })} aria-label={`Use ${p.name}`}>
              <Swatch colour={p.hex} label="" /> <span className="ml-2">{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <label htmlFor="arch-type">Vision type</label>
        <select id="arch-type" className="field" value={value.type} onChange={(e) => set({ type: e.target.value as CvdType })}>
          {(Object.keys(TYPE_LABELS) as CvdType[]).map((t) => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <label htmlFor="arch-severity" className="flex justify-between"><span>Severity</span><span className="tabular-nums">{value.severity.toFixed(2)}</span></label>
        <input id="arch-severity" type="range" min={0} max={1} step={0.05} value={value.severity} onChange={(e) => set({ severity: Number(e.target.value) })} />
      </div>
      <div className="grid gap-1">
        <label htmlFor="arch-strength" className="flex justify-between"><span>Strength</span><span className="tabular-nums">{value.strength.toFixed(2)}</span></label>
        <input id="arch-strength" type="range" min={0} max={1} step={0.05} value={value.strength} onChange={(e) => set({ strength: Number(e.target.value) })} />
      </div>
      <div className="grid gap-1">
        <label htmlFor="arch-exposure" className="flex justify-between"><span>Exposure (stops)</span><span className="tabular-nums">{value.exposure.toFixed(2)}</span></label>
        <input id="arch-exposure" type="range" min={-2} max={2} step={0.05} value={value.exposure} onChange={(e) => set({ exposure: Number(e.target.value) })} />
      </div>
      <div className="grid gap-1">
        <label htmlFor="arch-contrast" className="flex justify-between"><span>Contrast</span><span className="tabular-nums">{value.contrast.toFixed(2)}</span></label>
        <input id="arch-contrast" type="range" min={0.6} max={1.6} step={0.05} value={value.contrast} onChange={(e) => set({ contrast: Number(e.target.value) })} />
      </div>
      <label className="flex min-h-11 items-center gap-3 md:col-span-2">
        <input type="checkbox" checked={value.simulate} onChange={(e) => set({ simulate: e.target.checked })} />
        Simulate view (show what a person with this deficiency would see)
      </label>
    </fieldset>
  )
}

/** The real numbers for the pixel, stage by stage. The row for the current step is marked. */
export function PixelPanel({ trace, active }: { trace: PixelTrace; active: TraceKey }) {
  const current = stageFor(trace, active)
  const index = trace.stages.indexOf(current)
  return (
    <div className="mt-4">
      <h3 className="text-lg">The pixel, step by step</h3>
      <p className="mt-1 text-sm text-muted">These numbers come from the same functions the shader copies. Change the pixel above to see them move.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <caption className="sr-only">One pixel at each shader stage</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1 pr-3 font-normal">Stage</th>
              <th scope="col" className="py-1 pr-3 font-normal">R, G, B</th>
              <th scope="col" className="py-1 pr-3 font-normal">Kind</th>
              <th scope="col" className="py-1 font-normal">Looks like</th>
            </tr>
          </thead>
          <tbody>
            {trace.stages.map((s, i) => (
              <tr key={s.key} aria-current={s === current ? 'step' : undefined} className={`border-t border-white/15 ${s === current ? 'bg-white/10 font-semibold' : i > index ? 'opacity-50' : ''}`}>
                <th scope="row" className="py-1 pr-3 text-left font-normal">{s.title}</th>
                <td className="py-1 pr-3 tabular-nums">{fmt(s.values)}</td>
                <td className="py-1 pr-3">{s.space}</td>
                <td className="py-1"><Swatch colour={hexOf(s.swatch)} label={`Colour at ${s.title}`} /> <span className="ml-1 tabular-nums">{hexOf(s.swatch)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm">
        <span className="text-muted">Formula at this step: </span>
        <code>{current.formula}</code>
      </p>
      <p className="mt-1 text-sm">
        <span className="text-muted">Pixel sent to the screen: </span>
        <Swatch colour={hexOf(trace.final255)} label="Final colour" /> <span className="tabular-nums">{hexOf(trace.final255)}</span>
      </p>
    </div>
  )
}

const NAMING_ROWS = ['sample', 'median', 'name', 'stable', 'heard'] as const

/** The colour-naming loop for the chosen pixel, using the app's own conversion and rules. */
export function NamingPanel({ hex, lighting, stepId }: { hex: string; lighting: Lighting; stepId: string }) {
  const raw = useMemo(() => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
    return (m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [128, 128, 128]) as [number, number, number]
  }, [hex])
  const adjusted = adjustRgb255(raw, lighting)
  const hsv = rgbToHsv(adjusted[0], adjusted[1], adjusted[2])
  const name = classifyRgb(adjusted[0], adjusted[1], adjusted[2])
  const reached = NAMING_ROWS.indexOf(stepId as (typeof NAMING_ROWS)[number])
  const row = (id: (typeof NAMING_ROWS)[number], label: string, value: string) => {
    const i = NAMING_ROWS.indexOf(id)
    return (
      <tr key={id} aria-current={id === stepId ? 'step' : undefined} className={`border-t border-white/15 ${id === stepId ? 'bg-white/10 font-semibold' : i > reached ? 'opacity-50' : ''}`}>
        <th scope="row" className="py-1 pr-3 text-left font-normal">{label}</th>
        <td className="py-1">{value}</td>
      </tr>
    )
  }
  return (
    <div className="mt-4">
      <h3 className="text-lg">Naming the colour</h3>
      <p className="mt-1 text-sm text-muted">The chosen pixel stands in for the median colour at the reticle.</p>
      <table className="mt-3 w-full text-left text-sm">
        <caption className="sr-only">Colour naming steps</caption>
        <tbody>
          {row('sample', 'Colour under the reticle', `rgb(${raw.join(', ')})`)}
          {row('median', 'After brightness and contrast', `rgb(${adjusted.join(', ')})`)}
          {row('name', 'Hue, saturation, value (OpenCV scale)', `${hsv.h}, ${hsv.s}, ${hsv.v}  gives “${name}”`)}
          {row('stable', 'Shown once steady for', '300 ms')}
          {row('heard', 'Label and voice say', name)}
        </tbody>
      </table>
    </div>
  )
}

/** The app's real Staircase, run with a made-up observer so the shape of the test can be seen. */
export function StaircasePanel() {
  const [threshold, setThreshold] = useState(0.09)
  const [seed, setSeed] = useState(7)
  const demo = useMemo(() => runStaircaseDemo(threshold, seed), [threshold, seed])
  const n = demo.trials.length
  const W = 420
  const H = 130
  const maxDelta = 0.4
  const px = (i: number) => 10 + (i / Math.max(1, n - 1)) * (W - 20)
  const py = (d: number) => H - 10 - (d / maxDelta) * (H - 20)
  const line = demo.trials.map((t, i) => `${px(i).toFixed(1)},${py(t.delta).toFixed(1)}`).join(' ')
  const reversals = demo.trials.filter((t) => t.reversal).length
  return (
    <div className="mt-4">
      <h3 className="text-lg">One axis, run for real</h3>
      <p className="mt-1 text-sm text-muted">
        A made-up observer whose true threshold you set answers with a realistic chance of being right. The code that steps the difference is the app’s own.
      </p>
      <div className="mt-3 grid gap-1">
        <label htmlFor="arch-thr" className="flex justify-between"><span>Observer’s true threshold</span><span className="tabular-nums">{threshold.toFixed(3)}</span></label>
        <input id="arch-thr" type="range" min={0.02} max={0.2} step={0.005} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
      </div>
      <button type="button" className="btn btn-secondary mt-2" onClick={() => setSeed((s) => s + 1)}>Run again with another random draw</button>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full max-w-lg" role="img" aria-label={`Difference over ${n} trials, ending at a threshold of ${demo.threshold.toFixed(3)} after ${reversals} reversals`}>
        <rect x={0} y={0} width={W} height={H} rx={8} fill="#0d1420" stroke="#4a5a70" />
        <line x1={10} x2={W - 10} y1={py(threshold)} y2={py(threshold)} stroke="#56b4e9" strokeDasharray="5 4" />
        <polyline points={line} fill="none" stroke="#e9eef5" strokeWidth={2} />
        {demo.trials.map((t, i) =>
          t.reversal ? <circle key={i} cx={px(i)} cy={py(t.delta)} r={4.5} fill="#f0e442" stroke="#0d1420" /> : null,
        )}
      </svg>
      <p className="mt-1 text-xs text-muted">White line: the colour difference shown each trial. Yellow dots: reversals. Blue dashes: the observer’s true threshold.</p>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        <div><dt className="text-muted">Trials</dt><dd className="tabular-nums">{n}</dd></div>
        <div><dt className="text-muted">Estimated threshold</dt><dd className="tabular-nums">{demo.threshold.toFixed(3)}</dd></div>
        <div><dt className="text-muted">Severity (M axis)</dt><dd className="tabular-nums">{demo.severity.toFixed(2)}</dd></div>
      </dl>
    </div>
  )
}
