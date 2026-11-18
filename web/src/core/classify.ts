import type { CvdType } from './Recolourer'
import { CALIBRATION_CONFIG, type CalibrationConfig } from './calibrationConfig'
import type { Axis } from './stimulus'

export interface AxisResult {
  threshold: number
  severity: number
}

export type AxisResults = Record<Axis, AxisResult>

export type CalibrationOutcome =
  | { status: 'ok'; type: CvdType; severity: number; axes: AxisResults }
  | { status: 'inconclusive'; message: string; axes: AxisResults }

export const INCONCLUSIVE_MESSAGE = 'Inconclusive: check display'

export function thresholdToSeverity(threshold: number, axis: Axis, config: CalibrationConfig = CALIBRATION_CONFIG): number {
  const lo = config.normalThreshold[axis]
  const s = (threshold - lo) / (config.maxThreshold[axis] - lo)
  return s < 0 ? 0 : s > 1 ? 1 : s
}

export function classifyThresholds(thresholds: Record<Axis, number>, config: CalibrationConfig = CALIBRATION_CONFIG): CalibrationOutcome {
  const axes: AxisResults = {
    L: { threshold: thresholds.L, severity: thresholdToSeverity(thresholds.L, 'L', config) },
    M: { threshold: thresholds.M, severity: thresholdToSeverity(thresholds.M, 'M', config) },
    S: { threshold: thresholds.S, severity: thresholdToSeverity(thresholds.S, 'S', config) },
  }
  const { L, M, S } = { L: axes.L.severity, M: axes.M.severity, S: axes.S.severity }

  // Every axis at the ceiling: more likely a display or lighting problem than a real result.
  if (L >= 1 && M >= 1 && S >= 1) return { status: 'inconclusive', message: INCONCLUSIVE_MESSAGE, axes }

  if (Math.max(L, M, S) < config.normalSeverityCutoff) return { status: 'ok', type: 'normal', severity: 0, axes }

  if (S > L && S > M && S - Math.max(L, M) >= config.tritanMargin) return { status: 'ok', type: 'tritan', severity: S, axes }
  return L >= M ? { status: 'ok', type: 'protan', severity: L, axes } : { status: 'ok', type: 'deutan', severity: M, axes }
}
