import { apiFetch, readErrorMessage, type FetchLike } from '../api/http'
import { ApiRequestError, ApiUnreachableError } from '../profile/ApiProfileRepository'
import type { StorageMode } from '../profile/ProfileRepository'
import { isCalibrationRecord, newestFirst, type CalibrationRecord, type NewRecord } from './types'

export interface RecordRepository {
  /** Where the last operation really happened. */
  readonly mode?: StorageMode
  /** Newest first. */
  list(): Promise<CalibrationRecord[]>
  add(record: NewRecord): Promise<CalibrationRecord>
  remove(id: string): Promise<void>
  clear(): Promise<void>
}

const newLocalId = (): string => `local-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
export const isLocalId = (id: string): boolean => id.startsWith('local-')

/** Test double: memory only. */
export class InMemoryRecordRepository implements RecordRepository {
  private records: CalibrationRecord[] = []
  async list(): Promise<CalibrationRecord[]> {
    return [...this.records].sort(newestFirst)
  }
  async add(record: NewRecord): Promise<CalibrationRecord> {
    const saved = { ...record, id: newLocalId() }
    this.records.push(saved)
    return saved
  }
  async remove(id: string): Promise<void> {
    this.records = this.records.filter((r) => r.id !== id)
  }
  async clear(): Promise<void> {
    this.records = []
  }
}

export const recordsStorageKey = (owner: string): string => `chromaassist.records.v1.${owner}`

/** Records in window.localStorage, one list per owner ("guest" or a user id). Corrupt data loads as empty. */
export class LocalRecordRepository implements RecordRepository {
  readonly mode: StorageMode = 'local'
  private readonly storage: Storage
  private readonly key: string

  constructor(owner = 'guest', storage: Storage = window.localStorage) {
    this.storage = storage
    this.key = recordsStorageKey(owner)
  }

  private read(): CalibrationRecord[] {
    try {
      const raw = this.storage.getItem(this.key)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed.filter(isCalibrationRecord) : []
    } catch {
      return []
    }
  }

  private write(records: CalibrationRecord[]): void {
    this.storage.setItem(this.key, JSON.stringify(records))
  }

  async list(): Promise<CalibrationRecord[]> {
    return this.read().sort(newestFirst)
  }
  async add(record: NewRecord): Promise<CalibrationRecord> {
    const saved: CalibrationRecord = { ...record, id: newLocalId() }
    this.write([...this.read(), saved])
    return saved
  }
  /** Insert or replace by id. Used for the offline cache and the pending queue. */
  async put(record: CalibrationRecord): Promise<void> {
    this.write([...this.read().filter((r) => r.id !== record.id), record])
  }
  /** Replace everything except records still waiting to be sent. */
  async replaceAll(records: CalibrationRecord[]): Promise<void> {
    this.write([...records, ...this.read().filter((r) => r.pending)])
  }
  async remove(id: string): Promise<void> {
    this.write(this.read().filter((r) => r.id !== id))
  }
  async clear(): Promise<void> {
    this.write([])
  }
}

/** Records on the signed-in account. Throws ApiUnreachableError when the server cannot be reached. */
export class ApiRecordRepository implements RecordRepository {
  private readonly baseUrl: string
  private readonly getToken: () => string | null
  private readonly fetchFn?: FetchLike

  constructor(baseUrl: string, getToken: () => string | null, fetchFn?: FetchLike) {
    this.baseUrl = baseUrl
    this.getToken = getToken
    this.fetchFn = fetchFn
  }

  private call(method: string, path: string, body?: unknown): Promise<Response> {
    return apiFetch({ baseUrl: this.baseUrl, method, path, body, token: this.getToken(), fetchFn: this.fetchFn })
  }

  private async fail(res: Response, what: string): Promise<never> {
    throw new ApiRequestError(res.status, await readErrorMessage(res, what))
  }

  async list(): Promise<CalibrationRecord[]> {
    const res = await this.call('GET', '/api/records')
    if (!res.ok) return this.fail(res, 'Could not load your records')
    const data = (await res.json()) as { records?: unknown }
    return Array.isArray(data.records) ? data.records.filter(isCalibrationRecord).sort(newestFirst) : []
  }

  async add(record: NewRecord): Promise<CalibrationRecord> {
    const res = await this.call('POST', '/api/records', record)
    if (!res.ok) return this.fail(res, 'Could not save the record')
    const saved: unknown = await res.json()
    if (!isCalibrationRecord(saved)) throw new ApiRequestError(res.status, 'Unexpected answer from the server')
    return saved
  }

  async remove(id: string): Promise<void> {
    const res = await this.call('DELETE', `/api/records/${encodeURIComponent(id)}`)
    if (!res.ok && res.status !== 404) await this.fail(res, 'Could not delete the record')
  }

  async clear(): Promise<void> {
    const res = await this.call('DELETE', '/api/records')
    if (!res.ok) await this.fail(res, 'Could not clear the records')
  }
}

/** The fields the server accepts: everything except the local id and the pending flag. */
export const toNewRecord = (r: CalibrationRecord): NewRecord => ({
  takenAt: r.takenAt,
  status: r.status,
  type: r.type,
  severity: r.severity,
  thresholds: r.thresholds,
  severities: r.severities,
  trials: r.trials,
  durationSec: r.durationSec,
})

/**
 * Signed-in storage: the server is the record of truth and this device keeps a copy. A test taken while the
 * server is unreachable is kept as "pending" on this device and sent the next time the list is loaded.
 */
export class SyncedRecordRepository implements RecordRepository {
  mode: StorageMode = 'server'
  private readonly api: RecordRepository
  private readonly local: LocalRecordRepository

  constructor(api: RecordRepository, local: LocalRecordRepository) {
    this.api = api
    this.local = local
  }

  private async flushPending(): Promise<void> {
    for (const r of (await this.local.list()).filter((x) => x.pending)) {
      const sent = await this.api.add(toNewRecord(r))
      await this.local.remove(r.id)
      await this.local.put(sent)
    }
  }

  async list(): Promise<CalibrationRecord[]> {
    try {
      await this.flushPending()
      const fromServer = await this.api.list()
      await this.local.replaceAll(fromServer)
      this.mode = 'server'
    } catch (err) {
      if (!(err instanceof ApiUnreachableError)) throw err
      this.mode = 'local'
    }
    return this.local.list()
  }

  async add(record: NewRecord): Promise<CalibrationRecord> {
    try {
      const saved = await this.api.add(record)
      await this.local.put(saved)
      this.mode = 'server'
      return saved
    } catch (err) {
      if (!(err instanceof ApiUnreachableError)) throw err
      this.mode = 'local'
      const pending: CalibrationRecord = { ...record, id: newLocalId(), pending: true }
      await this.local.put(pending)
      return pending
    }
  }

  async remove(id: string): Promise<void> {
    if (!isLocalId(id)) await this.api.remove(id) // a server record must really be deleted, so an outage is an error
    await this.local.remove(id)
  }

  async clear(): Promise<void> {
    await this.api.clear()
    await this.local.clear()
  }
}
