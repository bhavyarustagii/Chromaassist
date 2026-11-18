import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { CalibrationSession } from '../core/CalibrationSession'
import { CALIBRATION_CONFIG } from '../core/calibrationConfig'
import type { CalibrationOutcome } from '../core/classify'
import { linearToSrgb } from '../core/Recolourer'
import { TYPE_LABELS } from '../core/labels'
import { mulberry32, type Trial } from '../core/stimulus'
import { getProfileRepository } from '../profile/getProfileRepository'
import type { ProfileRepository, StorageMode } from '../profile/ProfileRepository'
import { getRecordRepository } from '../records/getRecordRepository'
import type { RecordRepository } from '../records/RecordRepository'
import type { NewRecord } from '../records/types'
import GlassPanel from './GlassPanel'

type Phase = 'instructions' | 'testing' | 'result'

const toCss = (rgb: readonly number[]): string => `rgb(${rgb.map((v) => Math.round(v * 255)).join(' ')})`
const BACKGROUND = (() => {
  const g = linearToSrgb(CALIBRATION_CONFIG.baseLinearGrey)
  return toCss([g, g, g])
})()

const AXIS_NAMES = { L: 'L axis (protan-type)', M: 'M axis (deutan-type)', S: 'S axis (tritan-type)' } as const

function toRecord(outcome: CalibrationOutcome, trials: number, durationSec: number): NewRecord {
  const { L, M, S } = outcome.axes
  return {
    takenAt: new Date().toISOString(),
    status: outcome.status,
    type: outcome.status === 'ok' ? outcome.type : null,
    severity: outcome.status === 'ok' ? outcome.severity : null,
    thresholds: { L: L.threshold, M: M.threshold, S: S.threshold },
    severities: { L: L.severity, M: M.severity, S: S.severity },
    trials,
    durationSec,
  }
}

export default function CalibrationRunner({ repository, recordRepository }: { repository?: ProfileRepository; recordRepository?: RecordRepository }) {
  const [phase, setPhase] = useState<Phase>('instructions')
  const [trial, setTrial] = useState<Trial | null>(null)
  const [progress, setProgress] = useState(0)
  const [questionNo, setQuestionNo] = useState(1)
  const [outcome, setOutcome] = useState<CalibrationOutcome | null>(null)
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const [savedTo, setSavedTo] = useState<StorageMode>('local')
  const [recorded, setRecorded] = useState<'idle' | 'saved' | 'failed'>('idle')
  const sessionRef = useRef<CalibrationSession | null>(null)
  const startedAtRef = useRef(0)

  const start = useCallback(() => {
    const seed = Math.floor(Math.random() * 2 ** 32)
    const session = new CalibrationSession(mulberry32(seed))
    sessionRef.current = session
    startedAtRef.current = Date.now()
    setRecorded('idle')
    setTrial(session.currentTrial())
    setProgress(0)
    setQuestionNo(1)
    setOutcome(null)
    setSaved('idle')
    setPhase('testing')
  }, [])

  const answer = useCallback((index: number) => {
    const session = sessionRef.current
    if (!session || session.done) return
    session.answer(index)
    setProgress(session.progress())
    if (session.done) {
      const result = session.result()
      setOutcome(result)
      setTrial(null)
      setPhase('result')
      if (result) {
        // Every finished test is kept, whether or not the person also saves it as their profile.
        const record = toRecord(result, session.trialsAnswered, Math.round((Date.now() - startedAtRef.current) / 1000))
        void (recordRepository ?? getRecordRepository())
          .add(record)
          .then(() => setRecorded('saved'))
          .catch(() => setRecorded('failed'))
      }
    } else {
      setTrial(session.currentTrial())
      setQuestionNo((n) => n + 1)
    }
  }, [recordRepository])

  useEffect(() => {
    if (phase !== 'testing') return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (['1', '2', '3', '4'].includes(e.key)) answer(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, answer])

  const save = async () => {
    if (!outcome || outcome.status !== 'ok') return
    setSaved('saving')
    try {
      const repo = repository ?? getProfileRepository()
      await repo.save({
        type: outcome.type,
        severity: outcome.severity,
        method: 'calibration',
        savedAt: new Date().toISOString(),
      })
      setSavedTo(repo.mode ?? 'local')
      setSaved('saved')
    } catch {
      setSaved('failed')
    }
  }

  if (phase === 'instructions') {
    return (
      <GlassPanel className="max-w-2xl p-6 md:p-8">
        <h2 className="text-2xl">Before you start</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 marker:text-sky">
          <li>Set your screen to full brightness.</li>
          <li>Turn off night mode, blue-light filters and any colour filters.</li>
          <li>Sit in neutral room lighting, without strong colour or glare on the screen.</li>
          <li>Each question shows four grey squares. One is slightly different in colour. Select it. If you cannot tell, guess.</li>
          <li>You can answer by clicking, tapping, or pressing 1, 2, 3 or 4. The squares are numbered left to right, top to bottom.</li>
        </ul>
        <p className="mt-4 text-sm text-muted">
          The test takes a few minutes. It gives a screening estimate, not a diagnosis, and screens are uncalibrated.
        </p>
        <button type="button" className="btn btn-primary mt-6" onClick={start}>Start the test</button>
      </GlassPanel>
    )
  }

  if (phase === 'testing' && trial) {
    return (
      <div>
        <div className="mb-3 flex items-center gap-4">
          <p className="text-sm" aria-live="polite">Question {questionNo}</p>
          <progress className="h-2 flex-1" value={progress} max={1} aria-label="Test progress" />
        </div>
        <div className="mx-auto grid w-full max-w-lg grid-cols-2 gap-4 rounded-3xl p-6" style={{ background: BACKGROUND }} role="group" aria-label="Choose the square that is different">
          {trial.patches.map((rgb, i) => (
            <button
              key={i}
              type="button"
              onClick={() => answer(i)}
              aria-label={`Square ${i + 1}`}
              className="aspect-square min-h-24 rounded-2xl text-lg font-semibold text-black/60 outline-offset-4"
              style={{ background: toCss(rgb) }}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-muted">Select the square that looks different, or press 1 to 4.</p>
      </div>
    )
  }

  // result
  return (
    <GlassPanel className="max-w-2xl p-6 md:p-8">
      <h2 className="text-2xl">Your result</h2>
      {outcome?.status === 'inconclusive' ? (
        <p className="mt-4 text-lg" role="status">{outcome.message}. Check brightness, night mode and lighting, then retake the test.</p>
      ) : outcome ? (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2" aria-live="polite">
          <dt className="text-muted">Type</dt>
          <dd className="text-lg font-semibold">{TYPE_LABELS[outcome.type]}</dd>
          <dt className="text-muted">Severity</dt>
          <dd className="text-lg font-semibold tabular-nums">{outcome.severity.toFixed(2)} (scale 0 to 1)</dd>
        </dl>
      ) : null}

      {outcome && (
        <table className="mt-5 w-full text-left text-sm">
          <caption className="sr-only">Measured thresholds by axis</caption>
          <thead>
            <tr className="text-muted">
              <th className="py-1 pr-4 font-normal">Axis</th>
              <th className="py-1 pr-4 font-normal">Threshold</th>
              <th className="py-1 font-normal">Severity</th>
            </tr>
          </thead>
          <tbody>
            {(['L', 'M', 'S'] as const).map((a) => (
              <tr key={a} className="border-t border-white/15">
                <td className="py-1 pr-4">{AXIS_NAMES[a]}</td>
                <td className="py-1 pr-4 tabular-nums">{outcome.axes[a].threshold.toFixed(3)}</td>
                <td className="py-1 tabular-nums">{outcome.axes[a].severity.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="mt-5 text-sm text-muted">
        This is a screening estimate, not a diagnosis. Screens are uncalibrated, so the numbers are relative to this display.
        If you have concerns about your colour vision, see an eye care professional.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-secondary" onClick={start}>Retake</button>
        {outcome?.status === 'ok' && (
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saved === 'saving' || saved === 'saved'}>
            {saved === 'saved' ? 'Profile saved' : 'Save profile'}
          </button>
        )}
        {saved === 'saved' && <Link to="/live" className="btn btn-primary">Open live view</Link>}
      </div>
      <p role="status" className="mt-3 text-sm">
        {saved === 'saved' && savedTo === 'server' && 'Saved on the server and on this device. The live view will use it.'}
        {saved === 'saved' && savedTo === 'local' && 'Saved on this device. The live view will use it.'}
        {saved === 'failed' && 'The profile could not be saved. Check that browser storage is allowed, then try again.'}
      </p>
      <p role="status" className="mt-2 text-sm text-muted">
        {recorded === 'saved' && (<>This test was added to your <Link to="/records" className="underline">recorded data</Link>.</>)}
        {recorded === 'failed' && 'This test could not be added to your recorded data. Check that browser storage is allowed.'}
      </p>
    </GlassPanel>
  )
}
