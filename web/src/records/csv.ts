import { TYPE_LABELS } from '../core/labels'
import type { CalibrationRecord } from './types'

const HEADER = ['taken_at', 'status', 'type', 'severity', 'threshold_L', 'threshold_M', 'threshold_S', 'severity_L', 'severity_M', 'severity_S', 'trials', 'duration_s']

const cell = (v: string | number | null): string => {
  if (v === null) return ''
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const toRow = (r: CalibrationRecord): (string | number | null)[] => [
  r.takenAt, r.status, r.type ? TYPE_LABELS[r.type] : null, r.severity,
  r.thresholds.L, r.thresholds.M, r.thresholds.S, r.severities.L, r.severities.M, r.severities.S,
  r.trials, r.durationSec,
]

/** A username can start with "-", which a spreadsheet would read as a formula. A leading apostrophe keeps it text. */
const safeName = (name: string): string => (/^[=+\-@]/.test(name) ? `'${name}` : name)

/** Records from several accounts, one CSV with the username first (oldest first). */
export function adminRecordsToCsv(records: readonly (CalibrationRecord & { username: string })[]): string {
  const rows = [...records].reverse().map((r) => [safeName(r.username), ...toRow(r)].map(cell).join(','))
  return [['username', ...HEADER].join(','), ...rows].join('\n') + '\n'
}

/** All records as CSV text (oldest first), for spreadsheets and papers. */
export function recordsToCsv(records: readonly CalibrationRecord[]): string {
  const rows = [...records].reverse().map((r) => toRow(r).map(cell).join(','))
  return [HEADER.join(','), ...rows].join('\n') + '\n'
}
