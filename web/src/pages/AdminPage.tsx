import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AdminClient, type AdminRecord, type AdminUser } from '../admin/AdminClient'
import { getApiUrl } from '../api/http'
import { getActiveSession } from '../auth/activeSession'
import { AuthRequestError } from '../auth/AuthClient'
import { useAuth } from '../auth/AuthContext'
import GlassPanel from '../components/GlassPanel'
import { TYPE_LABELS } from '../core/labels'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { adminRecordsToCsv } from '../records/csv'

const when = (iso: string | null): string => {
  if (!iso) return '–'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
const duration = (s: number | null): string => (s === null ? '–' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
const resultOf = (r: AdminRecord): string => (r.status === 'inconclusive' ? 'Inconclusive' : r.type ? TYPE_LABELS[r.type] : '–')

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

const errorText = (err: unknown): string =>
  err instanceof AuthRequestError
    ? err.message
    : err instanceof ApiUnreachableError
      ? 'The server cannot be reached right now.'
      : 'Something went wrong. Try again.'

/** Read-only overview of every account and every test record. Only shown to administrators. */
export default function AdminPage({ client }: { client?: AdminClient | null }) {
  const auth = useAuth()
  const adminClient = useMemo(() => {
    if (client !== undefined) return client
    const url = getApiUrl()
    return url ? new AdminClient(url) : null
  }, [client])
  const isAdmin = auth.status === 'signedIn' && auth.user?.isAdmin === true

  const [users, setUsers] = useState<AdminUser[]>([])
  const [records, setRecords] = useState<AdminRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    const token = getActiveSession()?.token
    if (!isAdmin || !adminClient || !token) return
    let cancelled = false
    Promise.all([adminClient.users(token), adminClient.records(token)])
      .then(([u, r]) => {
        if (cancelled) return
        setUsers(u)
        setRecords(r)
        setError(null)
      })
      .catch((err: unknown) => !cancelled && setError(errorText(err)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [isAdmin, adminClient])

  const shown = selected ? records.filter((r) => r.userId === selected) : records
  const selectedName = users.find((u) => u.id === selected)?.username
  const summary = useMemo(() => {
    const by = { protan: 0, deutan: 0, tritan: 0, normal: 0, inconclusive: 0 }
    for (const r of records) {
      if (r.status === 'inconclusive') by.inconclusive += 1
      else if (r.type) by[r.type] += 1
    }
    return { accounts: users.length, withTests: users.filter((u) => u.recordCount > 0).length, tests: records.length, by }
  }, [users, records])

  let body
  if (auth.status === 'loading') body = <p className="mt-6 text-muted" role="status">Checking your session…</p>
  else if (auth.status !== 'signedIn')
    body = (
      <GlassPanel className="mt-6 max-w-2xl p-6 md:p-8">
        <p>Sign in with an administrator account to see this page.</p>
        <Link to="/account" className="btn btn-primary mt-4 inline-flex">Sign in</Link>
      </GlassPanel>
    )
  else if (!isAdmin)
    body = (
      <GlassPanel className="mt-6 max-w-2xl p-6 md:p-8">
        <p role="alert">This account is not an administrator, so it cannot see other people’s tests.</p>
      </GlassPanel>
    )
  else if (loading) body = <p className="mt-6 text-muted" role="status">Loading all accounts…</p>
  else if (error) body = <p role="alert" className="mt-6 text-vermillion">{error}</p>
  else
    body = (
      <>
        <dl className="mt-6 grid max-w-3xl grid-cols-2 gap-4 md:grid-cols-4">
          <div><dt className="text-sm text-muted">Accounts</dt><dd className="text-2xl tabular-nums">{summary.accounts}</dd></div>
          <div><dt className="text-sm text-muted">With at least one test</dt><dd className="text-2xl tabular-nums">{summary.withTests}</dd></div>
          <div><dt className="text-sm text-muted">Tests</dt><dd className="text-2xl tabular-nums">{summary.tests}</dd></div>
          <div>
            <dt className="text-sm text-muted">Results</dt>
            <dd className="text-sm tabular-nums">
              Normal {summary.by.normal} · Protan {summary.by.protan} · Deutan {summary.by.deutan} · Tritan {summary.by.tritan} · Inconclusive {summary.by.inconclusive}
            </dd>
          </div>
        </dl>

        <h2 className="mt-10 text-2xl">Accounts</h2>
        {users.length === 0 ? (
          <p className="mt-3 text-muted">No accounts yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <caption className="sr-only">All accounts</caption>
              <thead>
                <tr className="text-muted">
                  <th scope="col" className="py-2 pr-4 font-normal">Username</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Joined</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Profile</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Tests</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Last test</th>
                  <th scope="col" className="py-2 font-normal"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-white/15">
                    <td className="py-2 pr-4">{u.username}</td>
                    <td className="py-2 pr-4">{when(u.createdAt)}</td>
                    <td className="py-2 pr-4">{u.profile ? `${TYPE_LABELS[u.profile.type]}, ${u.profile.severity.toFixed(2)}` : '–'}</td>
                    <td className="py-2 pr-4 tabular-nums">{u.recordCount}</td>
                    <td className="py-2 pr-4">{when(u.lastTestAt)}</td>
                    <td className="py-2">
                      <button type="button" className="btn btn-secondary" aria-label={`Show tests from ${u.username}`} disabled={u.recordCount === 0} onClick={() => setSelected(u.id)}>Show tests</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h2 className="mt-10 text-2xl">Tests</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-muted">
            {selectedName ? `${shown.length} from ${selectedName}` : `${shown.length} from all accounts`}
          </p>
          {selected && <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>Show all accounts</button>}
          {shown.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => download(selectedName ? `chromaassist-${selectedName}.csv` : 'chromaassist-all-records.csv', adminRecordsToCsv(shown))}>
              Download CSV
            </button>
          )}
        </div>
        {shown.length === 0 ? (
          <p className="mt-3 text-muted">No tests recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <caption className="sr-only">Calibration tests, newest first</caption>
              <thead>
                <tr className="text-muted">
                  <th scope="col" className="py-2 pr-4 font-normal">Username</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Taken</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Result</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Severity</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Threshold L</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Threshold M</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Threshold S</th>
                  <th scope="col" className="py-2 pr-4 font-normal">Trials</th>
                  <th scope="col" className="py-2 font-normal">Time</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-t border-white/15">
                    <td className="py-2 pr-4">{r.username}</td>
                    <td className="py-2 pr-4">{when(r.takenAt)}</td>
                    <td className="py-2 pr-4">{resultOf(r)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.severity === null ? '–' : r.severity.toFixed(2)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.thresholds.L.toFixed(3)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.thresholds.M.toFixed(3)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.thresholds.S.toFixed(3)}</td>
                    <td className="py-2 pr-4 tabular-nums">{r.trials}</td>
                    <td className="py-2 tabular-nums">{duration(r.durationSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-6 max-w-prose text-sm text-muted">
          This page is read-only. It shows usernames, not emails. Only use these results in line with what participants agreed to.
          Thresholds depend on each person’s screen, and none of this is a diagnosis.
        </p>
      </>
    )

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10">
      <h1 className="text-4xl md:text-5xl">Admin</h1>
      <p className="mt-2 max-w-prose text-muted">Every account and every test taken, for checking and exporting research data.</p>
      {body}
    </div>
  )
}
