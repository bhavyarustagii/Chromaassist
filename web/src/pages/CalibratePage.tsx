import CalibrationRunner from '../components/CalibrationRunner'

export default function CalibratePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Calibrate</h1>
      <p className="mt-2 max-w-prose text-muted">
        A short adaptive test that estimates your colour confusion type and a rough severity. It is a screening estimate and
        not a diagnosis.
      </p>
      <div className="mt-6">
        <CalibrationRunner />
      </div>
    </div>
  )
}
