export interface SplitState {
  split: number
  /** split value to return to when leaving "original only". */
  previous: number
}

/** Keyboard shortcut helper: toggle between "all original" (split = 1) and the previous split. */
export function toggleOriginal(state: SplitState): SplitState {
  if (state.split < 1) return { split: 1, previous: state.split }
  return { split: state.previous < 1 ? state.previous : 0, previous: 1 }
}
