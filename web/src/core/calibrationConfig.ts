/**
 * All calibration constants live here. Values marked TUNE are untuned first guesses:
 * adjust them with the Chrome DevTools "Emulate vision deficiency" runs in docs/VALIDATION.md.
 */
export const CALIBRATION_CONFIG = {
  /** Linear-light grey that every patch is built from (about sRGB 0.48). */
  baseLinearGrey: 0.2,
  /** Random per-patch luminance jitter, +-15%, so brightness cannot be used as a cue. */
  luminanceJitter: 0.15,

  /**
   * Relative change of one cone's response (0.25 = 25%). Capped at 0.4 because larger M-cone
   * changes leave the sRGB gamut on a mid-grey base (see axisSign).
   */
  startDelta: 0.25,
  minDelta: 0.005,
  maxDelta: 0.4,
  /**
   * Direction of the change per axis, chosen to keep the odd patch inside the sRGB gamut for the
   * largest deltas: L goes up, M goes DOWN (raising M pushes red below 0), S goes up.
   */
  axisSign: { L: 1, M: -1, S: 1 },
  /** Multiplicative step: delta *= stepFactor after 2 correct, delta /= stepFactor after 1 wrong. */
  stepFactor: 0.7,
  downAfterCorrect: 2,
  maxReversals: 6,
  maxTrials: 25,
  /** Threshold = mean of the last N reversal deltas. */
  thresholdReversals: 4,

  /**
   * TUNE, per axis: threshold (delta) at or below which an axis counts as normal, severity 0.
   * S is higher than L/M because healthy eyes are less sensitive on the blue (S-cone) axis; a single
   * shared value made normal-vision testers come out as mild tritan. The S value is a provisional
   * guess (2x L/M) until real normal-vision runs are recorded in docs/VALIDATION.md.
   */
  normalThreshold: { L: 0.03, M: 0.03, S: 0.06 },
  /**
   * TUNE, per axis: threshold at or above which an axis counts as maximally impaired, severity 1.
   * A model check (Machado simulation) suggests the "blind" axis of a simulated dichromat is only
   * roughly 2-3x less visible than for normal vision, so this should be a few times normalThreshold,
   * not the ceiling. Set it from your DevTools measurements.
   */
  maxThreshold: { L: 0.12, M: 0.12, S: 0.24 },
  /** TUNE: if the worst axis severity is below this, report normal. */
  normalSeverityCutoff: 0.15,
  /** TUNE: S must beat both L and M by this much (in severity) to be called tritan. */
  tritanMargin: 0.1,
} as const

export type CalibrationConfig = typeof CALIBRATION_CONFIG
