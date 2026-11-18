import { useState } from 'react'
import { Link } from 'react-router'
import GlassPanel from '../components/GlassPanel'
import { useAuth } from '../auth/AuthContext'
import { TYPE_LABELS } from '../core/labels'
import { recordsToCsv } from '../records/csv'
import type { RecordRepository } from '../records/RecordRepository'
import { useRecords } from '../records/useRecords'

const when = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
const duration = (s: number | null): string => (s === null ? '–' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export default function RecordsPage({ repository }: { repository?: RecordRepository }) {
  const auth = useAuth()
  const { records, loading, error, mode, remove, clear } = useRecords(repository)
  const [confirmClear, setConfirmClear] = useState(false)
  const pending = records.filter((r) => r.pending).length

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Recorded data</h1>
      <p className="mt-2 max-w-prose text-muted">
        Every calibration test you take is saved here with its measured thresholds, so you can compare runs over time.
      </p>

      <p className="mt-4 text-sm" role="status">
        {auth.status === 'signedIn' && auth.user
          ? mode === 'server'
            ? `Saved to the account “${auth.user.username}”. These records stay after you close the app.`
            : `Showing the copy on this device for “${auth.user.username}”. The server cannot be reached right now.`
          : 'You are not signed in, so these records are kept on this device only.'}
        {auth.status !== 'signedIn' && auth.available && (
          <> <Link to="/account" className="underline">Sign in</Link> to keep them on your account.</>
        )}
        {pending > 0 && ` ${pending} ${pending === 1 ? 'test is' : 'tests are'} waiting to be sent to the server.`}
      </p>

      {error && <p role="alert" className="mt-3 text-vermillion">{error}</p>}

      {loading ? (
        <p className="mt-8 text-muted" role="status">Loading your records…</p>
      ) : records.length === 0 ? (
        <GlassPanel className="mt-8 max-w-2xl p-6 md:p-8">
          <p>No tests recorded yet.</p>
          <Link to="/calibrate" className="btn btn-primary mt-4">Take the calibration test</Link>
        </GlassPanel>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <p className="text-muted">{records.length} {records.length === 1 ? 'test' : 'tests'}</p>
            <button type="button" className="btn btn-secondary" onClick={() => download('chromaassist-records.csv', recordsToCsv(records))}>Download CSV</button>
            {confirmClear ? (
              <span role="alert" className="flex flex-wrap items-center gap-3">
                <span>Delete all {records.length} records?</span>
                <button type="button" className="btn btn-secondary" onClick={() => { void clear(); setConfirmClear(false) }}>Yes, delete all</button>
                <button type="button" className="btn btn-secondary" onClick={() => setConfirmClear(false)}>Keep them</button>
              </span>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmClear(true)}>Delete all</button>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">Calibration tests, newest first</caption>
              <thead>
                <tr className="text-muted">
                  <th scope="col" className="py-2 pr-4 font-normal">Taken</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Result</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Severity</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Threshold L</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Threshold M</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Threshold S</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Trials</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Time</th>
                  <th scope="col" className="py-2 font-normal"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} className="border-t border-white/15">
                    <td className="py-2 pr-4">{when(r.takenAt)}{r.pending && <span className="ml-2 text-muted">(not sent yet)</span>}</td>
                    <td className="py-2 pr-4">{r.status === 'inconclusive' ? 'Inconclusive' : r.type ? TYPE_LABELS[r.type] : '–'}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.severity === null ? '–' : r.severity.toFixed(2)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.thresholds.L.toFixed(3)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.thresholds.M.toFixed(3)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.thresholds.S.toFixed(3)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.trials}</td>
                    <td className="py-2 pr-4 tabular-nums">{duration(r.durationSec)}</td>
                    <td className="py-2">
                      <button type="button" className="btn btn-secondary" aria-label={`Delete the test from ${when(r.takenAt)}`} onClick={() => void remove(r.id)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-prose text-sm text-muted">
            Thresholds are the smallest colour difference you could reliably spot on each cone axis. They are relative to this display.
            This is screening information, not a diagnosis.
          </p>
        </>
      )}
    </div>
  )
}
