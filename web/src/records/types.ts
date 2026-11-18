import type { CvdType } from '../core/Recolourer'

export interface AxisValues {
  L: number
  M: number
  S: number
}

/** One finished calibration run. */
export interface CalibrationRecord {
  id: string
  /** ISO timestamp */
  takenAt: string
  status: 'ok' | 'inconclusive'
  /** null for an inconclusive run */
  type: CvdType | null
  /** 0..1, null for an inconclusive run */
  severity: number | null
  /** Measured threshold per cone axis */
  thresholds: AxisValues
  /** Severity per cone axis, 0..1 */
  severities: AxisValues
  trials: number
  durationSec: number | null
  /** True while a record made offline is waiting to be sent to the server. */
  pending?: boolean
}

export type NewRecord = Omit<CalibrationRecord, 'id' | 'pending'>

const TYPES: readonly string[] = ['protan', 'deutan', 'tritan', 'normal']
const isAxes = (v: unknown): v is AxisValues => {
  if (typeof v !== 'object' || v === null) return false
  const a = v as Record<string, unknown>
  return typeof a.L === 'number' && typeof a.M === 'number' && typeof a.S === 'number'
}

export function isCalibrationRecord(v: unknown): v is CalibrationRecord {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    typeof r.takenAt === 'string' &&
    (r.status === 'ok' || r.status === 'inconclusive') &&
    (r.type === null || (typeof r.type === 'string' && TYPES.includes(r.type))) &&
    (r.severity === null || typeof r.severity === 'number') &&
    isAxes(r.thresholds) &&
    isAxes(r.severities) &&
    typeof r.trials === 'number' &&
    (r.durationSec === null || typeof r.durationSec === 'number')
  )
}

export const newestFirst = (a: CalibrationRecord, b: CalibrationRecord): number => b.takenAt.localeCompare(a.takenAt)
