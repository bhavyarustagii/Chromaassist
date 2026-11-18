import { Link } from 'react-router'
import GlassPanel from '../components/GlassPanel'

export default function CalibratePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Calibrate</h1>
      <GlassPanel className="mt-6 max-w-2xl p-6 md:p-8">
        <p>The calibration test is not built yet. Until it is, choose a type and severity by hand in the live view.</p>
        <Link to="/live" className="btn btn-primary mt-5">Open live view</Link>
      </GlassPanel>
    </div>
  )
}
