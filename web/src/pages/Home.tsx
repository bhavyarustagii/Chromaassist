import { Link } from 'react-router'
import BeforeAfterDemo from '../components/BeforeAfterDemo'
import GlassPanel from '../components/GlassPanel'

const STEPS = [
  { title: 'Calibrate', text: 'Take a short test that finds which colours you confuse. It gives a type and a rough severity, as a screening estimate and not a diagnosis.' },
  { title: 'Open the live view', text: 'Your webcam feed is recoloured on your graphics card using that profile. Frames stay in the browser.' },
  { title: 'Name what you see', text: 'Move a reticle over an object to read and hear its colour name.' },
]

const LIMITS = [
  'Screens are not colour-calibrated, so results differ between displays and lighting.',
  'Webcams change colour through white balance and compression, so what the app sees is not exact.',
  'The simulation models typical deficiencies. It cannot show what one particular person sees.',
  'Severity is a relative estimate for this tool. It is not a diagnosis.',
  'Do not rely on it for safety-critical decisions such as signals, wiring or medicine labels.',
  'Built and tested for current Chrome and Edge. Other browsers may behave differently.',
]

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8">
      <section className="grid grid-cols-12 gap-x-6 pt-10 md:pt-16" aria-labelledby="hero-title">
        <div className="col-span-12 lg:col-span-9">
          <h1 id="hero-title" className="text-4xl md:text-6xl">Make colours that look alike easier to tell apart</h1>
          <p className="mt-6 max-w-prose text-lg text-muted">
            ChromaAssist recolours a live camera view for your type of colour vision deficiency. It is an assistive tool: it
            does not cure or diagnose anything, and your video never leaves this device.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/calibrate" className="btn btn-primary">Calibrate your profile</Link>
            <Link to="/live" className="btn btn-secondary">Open live view</Link>
          </div>
        </div>
      </section>

      <section className="mt-14" aria-label="Before and after demo">
        <BeforeAfterDemo />
      </section>

      <section className="mt-20 grid grid-cols-12 gap-x-6 gap-y-6" aria-labelledby="how-title">
        <h2 id="how-title" className="col-span-12 text-3xl md:col-span-4">How it works</h2>
        <ol className="col-span-12 md:col-span-8">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid grid-cols-[3rem_1fr] gap-x-4 border-t border-white/15 py-5">
              <span className="font-display text-3xl text-muted" aria-hidden="true">{i + 1}</span>
              <div>
                <h3 className="text-xl">{s.title}</h3>
                <p className="mt-1 max-w-prose text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20 grid grid-cols-12 gap-x-6 gap-y-6" aria-labelledby="limits-title">
        <h2 id="limits-title" className="col-span-12 text-3xl md:col-span-4">Honest limits</h2>
        <GlassPanel className="col-span-12 p-6 md:col-span-8 md:p-8">
          <ul className="list-disc space-y-3 pl-5 marker:text-sky">
            {LIMITS.map((l) => (
              <li key={l} className="max-w-prose">{l}</li>
            ))}
          </ul>
        </GlassPanel>
      </section>
    </div>
  )
}
