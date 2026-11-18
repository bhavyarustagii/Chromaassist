import { getApiUrl } from '../api/http'
import { getActiveSession } from '../auth/activeSession'
import { ApiRecordRepository, LocalRecordRepository, SyncedRecordRepository, type RecordRepository } from './RecordRepository'

let cached: { key: string; repo: RecordRepository } | null = null

/**
 * Signed in (with a server configured): account records on the server with a copy on this device.
 * Otherwise: records on this device only, under "guest". The same object is returned while nothing changes.
 */
export function getRecordRepository(): RecordRepository {
  const apiUrl = getApiUrl()
  const session = apiUrl ? getActiveSession() : null
  const key = session ? `user:${session.user.id}:${session.token}` : 'guest'
  if (cached?.key !== key) {
    const repo = session
      ? new SyncedRecordRepository(new ApiRecordRepository(apiUrl, () => getActiveSession()?.token ?? null), new LocalRecordRepository(session.user.id))
      : new LocalRecordRepository('guest')
    cached = { key, repo }
  }
  return cached.repo
}
