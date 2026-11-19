import { useEffect, useReducer } from 'react'

export interface PlayerState {
  index: number
  /** Progress inside the current step, 0..1. The packet travels during the first part, then rests. */
  t: number
  playing: boolean
}

/** Share of each step spent moving along the arrow. The rest is a pause so the step can be read. */
export const TRAVEL_SHARE = 0.55

export const travelProgress = (t: number): number => Math.min(1, Math.max(0, t / TRAVEL_SHARE))

/** Moves the clock forward. Carries leftover time into the next step and stops at the last one. */
export function advance(s: PlayerState, dtMs: number, stepMs: number, last: number): PlayerState {
  if (!s.playing) return s
  let t = s.t + dtMs / stepMs
  let index = s.index
  while (t >= 1) {
    if (index >= last) return { index: last, t: 1, playing: false }
    index += 1
    t -= 1
  }
  return { index, t, playing: true }
}

export type PlayerAction =
  | { type: 'tick'; dtMs: number; stepMs: number; last: number }
  | { type: 'play'; last: number }
  | { type: 'pause' }
  | { type: 'goto'; index: number; last: number }
  | { type: 'reset' }

export const INITIAL_PLAYER: PlayerState = { index: 0, t: 1, playing: false }

export function playerReducer(s: PlayerState, a: PlayerAction): PlayerState {
  switch (a.type) {
    case 'tick':
      return advance(s, a.dtMs, a.stepMs, a.last)
    case 'play':
      // At the end, play starts over from the first step.
      return s.index >= a.last && s.t >= 1 ? { index: 0, t: 0, playing: true } : { ...s, playing: true }
    case 'pause':
      return { ...s, playing: false }
    case 'goto': {
      const index = Math.min(a.last, Math.max(0, a.index))
      return { index, t: s.playing ? 0 : 1, playing: s.playing }
    }
    case 'reset':
      return INITIAL_PLAYER
  }
}

const FRAME_MS = 33

/** Drives the player clock while playing. `stepMs` is how long one step takes. */
export function usePlayer(last: number, stepMs: number) {
  const [state, dispatch] = useReducer(playerReducer, INITIAL_PLAYER)
  useEffect(() => {
    if (!state.playing) return
    const id = window.setInterval(() => dispatch({ type: 'tick', dtMs: FRAME_MS, stepMs, last }), FRAME_MS)
    return () => window.clearInterval(id)
  }, [state.playing, stepMs, last])
  return { state, dispatch }
}
