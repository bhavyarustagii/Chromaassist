import { useCallback, useEffect, useState } from 'react'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { getRecordRepository } from './getRecordRepository'
import type { RecordRepository } from './RecordRepository'
import type { CalibrationRecord } from './types'

export interface UseRecords {
  records: CalibrationRecord[]
  loading: boolean
  /** A message to show, or null. */
  error: string | null
  /** 'server' when the list came from the account, 'local' when it came from this device. */
  mode: 'server' | 'local'
  remove(id: string): Promise<void>
  clear(): Promise<void>
}

const messageFor = (err: unknown, what: string): string =>
  err instanceof ApiUnreachableError ? `${what} The server cannot be reached right now.` : `${what} Try again.`

/** Loads the records of whoever is signed in (or this device's guest records). */
export function useRecords(repository?: RecordRepository): UseRecords {
  const repo = repository ?? getRecordRepository()
  const [state, setState] = useState<{ records: CalibrationRecord[]; loading: boolean; error: string | null; mode: 'server' | 'local' }>({
    records: [],
    loading: true,
    error: null,
    mode: 'local',
  })

  useEffect(() => {
    let cancelled = false
    repo
      .list()
      .then((records) => {
        if (!cancelled) setState({ records, loading: false, error: null, mode: repo.mode ?? 'local' })
      })
      .catch((err: unknown) => {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: messageFor(err, 'Could not load your records.') }))
      })
    return () => {
      cancelled = true
    }
  }, [repo])

  const remove = useCallback(
    async (id: string) => {
      try {
        await repo.remove(id)
        setState((s) => ({ ...s, records: s.records.filter((r) => r.id !== id), error: null }))
      } catch (err) {
        setState((s) => ({ ...s, error: messageFor(err, 'Could not delete that record.') }))
      }
    },
    [repo],
  )

  const clear = useCallback(async () => {
    try {
      await repo.clear()
      setState((s) => ({ ...s, records: [], error: null }))
    } catch (err) {
      setState((s) => ({ ...s, error: messageFor(err, 'Could not clear the records.') }))
    }
  }, [repo])

  return { ...state, remove, clear }
}
