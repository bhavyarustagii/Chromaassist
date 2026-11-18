import { useEffect, useRef, useState } from 'react'
import { Recolourer, type CvdType } from '../core/Recolourer'
import { SIMULATED_NAMES, TYPE_LABELS } from '../core/labels'
import { CHART_DESCRIPTION, CHART_H, CHART_W, drawChart } from '../demo/chart'
import { processPixels } from '../demo/processPixels'
import GlassPanel from './GlassPanel'

type DemoType = Exclude<CvdType, 'normal'>
const DEMO_TYPES: DemoType[] = ['deutan', 'protan', 'tritan']

function paint(canvas: HTMLCanvasElement | null, data: Uint8ClampedArray): void {
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data), CHART_W, CHART_H), 0, 0)
}

export default function BeforeAfterDemo() {
  const [type, setType] = useState<DemoType>('deutan')
  const beforeRef = useRef<HTMLCanvasElement>(null)
  const afterRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const base = document.createElement('canvas')
    base.width = CHART_W
    base.height = CHART_H
    const ctx = base.getContext('2d')
    if (!ctx) return
    drawChart(ctx)
    const src = ctx.getImageData(0, 0, CHART_W, CHART_H).data
    const recolourer = new Recolourer({ type, severity: 1, strength: 1 })
    paint(beforeRef.current, processPixels(src, recolourer, 'original', true))
    paint(afterRef.current, processPixels(src, recolourer, 'corrected', true))
  }, [type])

  const name = SIMULATED_NAMES[type]

  return (
    <GlassPanel className="p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-3xl">See the difference</h2>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-1">
          <legend className="mb-1 text-sm text-muted">Simulate</legend>
          {DEMO_TYPES.map((t) => (
            <label key={t} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="demo-type" value={t} checked={type === t} onChange={() => setType(t)} />
              {TYPE_LABELS[t]}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="mt-6 grid grid-cols-12 gap-6">
        <figure className="col-span-12 md:col-span-6">
          <canvas ref={beforeRef} width={CHART_W} height={CHART_H} role="img" className="w-full rounded-2xl bg-[#f6f5f0]"
            aria-label={`Without recolouring, as seen with ${name}. ${CHART_DESCRIPTION}`} />
          <figcaption className="mt-2 text-sm text-muted">Without recolouring, as seen with {name}</figcaption>
        </figure>
        <figure className="col-span-12 md:col-span-6">
          <canvas ref={afterRef} width={CHART_W} height={CHART_H} role="img" className="w-full rounded-2xl bg-[#f6f5f0]"
            aria-label={`With recolouring, as seen with ${name}. ${CHART_DESCRIPTION}`} />
          <figcaption className="mt-2 text-sm text-muted">With recolouring, as seen with {name}</figcaption>
        </figure>
      </div>

      <p className="mt-5 max-w-prose text-sm text-muted">
        Both charts show the same map through a model of {name} at full severity. The simulation is an approximation and
        differs from person to person, so use it to compare the two charts rather than to judge how anyone sees colour.
      </p>
    </GlassPanel>
  )
}
