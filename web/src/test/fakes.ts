import type { FetchLike } from '../api/http'
import type { CalibrationRecord, NewRecord } from '../records/types'

export const json = (status: number, body?: unknown): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: unknown
}

/** A fetch that records each call and answers from a handler. */
export function fakeFetch(handler: (call: Call) => Response | Promise<Response>): { fetchFn: FetchLike; calls: Call[] } {
  const calls: Call[] = []
  const fetchFn: FetchLike = async (url, init) => {
    const call: Call = {
      url,
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    }
    calls.push(call)
    return handler(call)
  }
  return { fetchFn, calls }
}

export const newRecord = (over: Partial<NewRecord> = {}): NewRecord => ({
  takenAt: '2026-11-01T10:00:00.000Z',
  status: 'ok',
  type: 'deutan',
  severity: 0.6,
  thresholds: { L: 0.03, M: 0.09, S: 0.06 },
  severities: { L: 0, M: 0.6, S: 0 },
  trials: 70,
  durationSec: 140,
  ...over,
})

export const savedRecord = (id: string, over: Partial<CalibrationRecord> = {}): CalibrationRecord => ({ ...newRecord(), id, ...over })
