import { useEffect, useMemo, useState } from 'react'
import GlassPanel from '../components/GlassPanel'
import { FLOWS, ZONES, type Flow, type FlowStep } from '../architecture/flows'
import FlowDiagram, { type PacketLook } from '../architecture/FlowDiagram'
import { NamingPanel, PixelControls, PixelPanel, StaircasePanel, INITIAL_SAMPLE, type SampleState } from '../architecture/Panels'
import { usePlayer, travelProgress } from '../architecture/player'
import { hexOf, rgbOfHex, stageFor, tracePixel, type PixelTrace } from '../architecture/pixelTrace'
import type { Lighting } from '../core/lighting'

const BASE_STEP_MS = 3400
const SPEEDS = [0.5, 1, 2] as const
const FRAME_COLOUR = '#c8d1de'
const BRIGHTNESS_COLOUR = '#e9d9a6'
const RECORD_COLOUR = '#56b4e9'

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const q = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(q.matches)
    q.addEventListener?.('change', on)
    return () => q.removeEventListener?.('change', on)
  }, [])
  return reduced
}

function packetFor(step: FlowStep, trace: PixelTrace): PacketLook {
  const shape = step.packet ?? 'frame'
  const colour =
    shape === 'pixel' ? hexOf(stageFor(trace, step.trace ?? 'source').swatch) : shape === 'brightness' ? BRIGHTNESS_COLOUR : shape === 'record' ? RECORD_COLOUR : FRAME_COLOUR
  return { colour, label: step.output, shape }
}

function FlowView({ flow, sample, setSample }: { flow: Flow; sample: SampleState; setSample(s: SampleState): void }) {
  const last = flow.steps.length - 1
  const reduced = useReducedMotion()
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1)
  const { state, dispatch } = usePlayer(last, BASE_STEP_MS / speed)
  const step = flow.steps[state.index]

  const lighting: Lighting = { exposure: sample.exposure, contrast: sample.contrast }
  const trace = useMemo(
    () => tracePixel(rgbOfHex(sample.hex), { type: sample.type, severity: sample.severity, strength: sample.strength }, { lighting: { exposure: sample.exposure, contrast: sample.contrast }, simulateView: sample.simulate }),
    [sample],
  )
  const travel = reduced ? 1 : travelProgress(state.t)

  const selectNode = (nodeId: string) => {
    const same = step.node === nodeId
    const i = same ? state.index : flow.steps.findIndex((s) => s.node === nodeId)
    dispatch({ type: 'pause' })
    if (i >= 0) dispatch({ type: 'goto', index: i, last })
  }

  return (
    <>
      <GlassPanel className="mt-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Playback">
          <button type="button" className="btn btn-primary" onClick={() => dispatch(state.playing ? { type: 'pause' } : { type: 'play', last })}>
            {state.playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="btn btn-secondary" disabled={state.index === 0} onClick={() => dispatch({ type: 'goto', index: state.index - 1, last })}>Back</button>
          <button type="button" className="btn btn-secondary" disabled={state.index === last} onClick={() => dispatch({ type: 'goto', index: state.index + 1, last })}>Next</button>
          <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: 'reset' })}>Restart</button>
          <label className="flex items-center gap-2 text-sm">
            Speed
            <select className="field" value={speed} onChange={(e) => setSpeed(Number(e.target.value) as (typeof SPEEDS)[number])}>
              {SPEEDS.map((s) => (
                <option key={s} value={s}>{s}x</option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[12rem] flex-1 items-center gap-3 text-sm">
            <span className="whitespace-nowrap">Step {state.index + 1} of {flow.steps.length}</span>
            <input type="range" min={1} max={flow.steps.length} step={1} value={state.index + 1} aria-label="Go to step" onChange={(e) => dispatch({ type: 'goto', index: Number(e.target.value) - 1, last })} />
          </label>
        </div>

        <div className="mt-4 overflow-x-auto" data-testid="diagram-scroll">
          <FlowDiagram flow={flow} stepIndex={state.index} travel={travel} packet={packetFor(step, trace)} onSelectNode={selectNode} />
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="Legend">
          {Object.entries(ZONES).map(([key, z]) => (
            <li key={key} className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm border-2" style={{ borderColor: z.colour }} />{z.label}</li>
          ))}
          <li>Packet: square = a pixel, wide box = a video frame, circle = a brightness reading, diamond = data</li>
        </ul>
      </GlassPanel>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <GlassPanel className="p-6" aria-live={state.playing ? 'off' : 'polite'} data-testid="step-detail">
          <p className="text-sm text-muted">Step {state.index + 1} of {flow.steps.length}</p>
          <h2 className="mt-1 text-2xl">{step.title}</h2>
          <p className="mt-3 max-w-prose">{step.text}</p>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">Goes in</dt><dd>{step.input}</dd></div>
            <div><dt className="text-muted">Comes out</dt><dd>{step.output}</dd></div>
          </dl>
          {step.facts && (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
              {step.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm"><span className="text-muted">In the code: </span><code>{step.file}</code></p>

          {step.panel === 'pixel' && <PixelPanel trace={trace} active={step.trace ?? 'source'} />}
          {step.panel === 'naming' && <NamingPanel hex={sample.hex} lighting={lighting} stepId={step.id} />}
          {step.panel === 'staircase' && <StaircasePanel />}
          {flow.id === 'live' && <PixelControls value={sample} onChange={setSample} />}
        </GlassPanel>

        <GlassPanel className="p-6">
          <h2 className="text-xl">All steps</h2>
          <ol className="mt-3 space-y-1">
            {flow.steps.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={i === state.index ? 'step' : undefined}
                  onClick={() => {
                    dispatch({ type: 'pause' })
                    dispatch({ type: 'goto', index: i, last })
                  }}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm ${i === state.index ? 'bg-white/15 font-semibold' : i < state.index ? 'text-muted hover:bg-white/10' : 'hover:bg-white/10'}`}
                >
                  <span className="mr-2 tabular-nums text-muted">{i + 1}.</span>
                  {s.title}
                </button>
              </li>
            ))}
          </ol>
        </GlassPanel>
      </div>
    </>
  )
}

export default function ArchitecturePage() {
  const [flowId, setFlowId] = useState(FLOWS[0].id)
  const [sample, setSample] = useState<SampleState>(INITIAL_SAMPLE)
  const flow = FLOWS.find((f) => f.id === flowId) ?? FLOWS[0]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">How it works</h1>
      <p className="mt-2 max-w-prose text-muted">
        Follow the data through ChromaAssist. Press Play, step through, or click any box. The packet is real data: the live example is a single pixel
        whose colour is calculated by the app’s own code at every stage.
      </p>

      <div role="tablist" aria-label="Choose a flow" className="mt-6 flex flex-wrap gap-2">
        {FLOWS.map((f) => (
          <button key={f.id} type="button" role="tab" id={`tab-${f.id}`} aria-selected={f.id === flowId} aria-controls="flow-panel" className={`btn ${f.id === flowId ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFlowId(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <p className="mt-3 max-w-prose text-sm text-muted">{flow.summary}</p>

      <div id="flow-panel" role="tabpanel" aria-labelledby={`tab-${flow.id}`}>
        <FlowView key={flow.id} flow={flow} sample={sample} setSample={setSample} />
      </div>
    </div>
  )
}
