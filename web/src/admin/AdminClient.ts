import { apiFetch, readErrorMessage, type FetchLike } from '../api/http'
import { AuthRequestError } from '../auth/AuthClient'
import type { CvdType } from '../core/Recolourer'
import { isCalibrationRecord, type CalibrationRecord } from '../records/types'

export interface AdminUser {
  id: string
  username: string
  createdAt: string
  profile: { type: CvdType; severity: number; method: 'calibration' | 'manual' } | null
  recordCount: number
  lastTestAt: string | null
}

export type AdminRecord = CalibrationRecord & { userId: string; username: string }

const isAdminUser = (v: unknown): v is AdminUser => {
  if (typeof v !== 'object' || v === null) return false
  const u = v as Record<string, unknown>
  return typeof u.id === 'string' && typeof u.username === 'string' && typeof u.createdAt === 'string' && typeof u.recordCount === 'number'
}

const isAdminRecord = (v: unknown): v is AdminRecord => {
  if (!isCalibrationRecord(v)) return false
  const extra = v as unknown as Record<string, unknown>
  return typeof extra.userId === 'string' && typeof extra.username === 'string'
}

/** Read-only calls for the admin page. The server refuses anyone who is not on its admin list. */
export class AdminClient {
  private readonly baseUrl: string
  private readonly fetchFn?: FetchLike

  constructor(baseUrl: string, fetchFn?: FetchLike) {
    this.baseUrl = baseUrl
    this.fetchFn = fetchFn
  }

  private async get(path: string, token: string, fallback: string): Promise<unknown> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method: 'GET', path, token, fetchFn: this.fetchFn })
    if (!res.ok) throw new AuthRequestError(res.status, await readErrorMessage(res, fallback))
    return res.json()
  }

  async users(token: string): Promise<AdminUser[]> {
    const data = (await this.get('/api/admin/users', token, 'Could not load the accounts.')) as { users?: unknown }
    return Array.isArray(data.users) ? data.users.filter(isAdminUser) : []
  }

  async records(token: string): Promise<AdminRecord[]> {
    const data = (await this.get('/api/admin/records', token, 'Could not load the test records.')) as { records?: unknown }
    return Array.isArray(data.records) ? data.records.filter(isAdminRecord) : []
  }
}
