import { isStoredProfile, type ProfileRepository, type StoredProfile } from './ProfileRepository'

/** The server could not be reached, timed out, or is failing (5xx / 429). Callers may fall back to local storage. */
export class ApiUnreachableError extends Error {
  constructor(message = 'The profile server is unreachable') {
    super(message)
    this.name = 'ApiUnreachableError'
  }
}

/** The server answered with a client error that retrying or falling back will not fix. */
export class ApiRequestError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}

export const API_CREDENTIALS_KEY = 'chromaassist.api.credentials.v1'

interface Credentials {
  id: string
  editToken: string
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

function readCredentials(storage: Storage): Credentials | null {
  try {
    const raw = storage.getItem(API_CREDENTIALS_KEY)
    if (!raw) return null
    const c: unknown = JSON.parse(raw)
    if (typeof c === 'object' && c !== null && typeof (c as Credentials).id === 'string' && typeof (c as Credentials).editToken === 'string') {
      return c as Credentials
    }
  } catch {
    /* fall through */
  }
  return null
}

/**
 * Stores the profile on the ChromaAssist server. The id and edit token are kept in this browser:
 * the token is the only credential, so clearing browser data means the server copy can no longer be edited.
 */
export class ApiProfileRepository implements ProfileRepository {
  private readonly baseUrl: string
  private readonly storage: Storage
  private readonly fetchFn: FetchLike
  private readonly timeoutMs: number

  constructor(
    baseUrl: string,
    storage: Storage = window.localStorage,
    fetchFn: FetchLike = (input, init) => fetch(input, init),
    timeoutMs = 5000,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.storage = storage
    this.fetchFn = fetchFn
    this.timeoutMs = timeoutMs
  }

  /** True when this browser holds credentials for a server profile. */
  hasCredentials(): boolean {
    return readCredentials(this.storage) !== null
  }

  private async request(method: string, path: string, body?: unknown, token?: string): Promise<Response> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)
    try {
      const headers: Record<string, string> = {}
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      if (token) headers['x-edit-token'] = token
      const res = await this.fetchFn(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      })
      if (res.status >= 500 || res.status === 429) throw new ApiUnreachableError(`Server responded ${res.status}`)
      return res
    } catch (err) {
      if (err instanceof ApiUnreachableError) throw err
      throw new ApiUnreachableError() // network failure, CORS block or timeout
    } finally {
      clearTimeout(timer)
    }
  }

  async load(): Promise<StoredProfile | null> {
    const creds = readCredentials(this.storage)
    if (!creds) return null
    const res = await this.request('GET', `/api/profiles/${encodeURIComponent(creds.id)}`)
    if (res.status === 404) {
      this.storage.removeItem(API_CREDENTIALS_KEY) // server no longer has it (for example a reset database)
      return null
    }
    if (!res.ok) throw new ApiRequestError(res.status, 'Could not load the profile')
    const data: unknown = await res.json()
    const d = data as { type?: unknown; severity?: unknown; method?: unknown; updatedAt?: unknown }
    const profile = { type: d.type, severity: d.severity, method: d.method, savedAt: d.updatedAt }
    return isStoredProfile(profile) ? profile : null
  }

  async save(profile: StoredProfile): Promise<void> {
    const body = { type: profile.type, severity: profile.severity, method: profile.method }
    const creds = readCredentials(this.storage)
    if (creds) {
      const res = await this.request('PUT', `/api/profiles/${encodeURIComponent(creds.id)}`, body, creds.editToken)
      if (res.ok) return
      // 403/404: the server forgot this profile or the token no longer matches. Create a fresh one.
      if (res.status !== 403 && res.status !== 404 && res.status !== 401) throw new ApiRequestError(res.status, 'Could not update the profile')
    }
    const res = await this.request('POST', '/api/profiles', body)
    if (!res.ok) throw new ApiRequestError(res.status, 'Could not save the profile')
    const created = (await res.json()) as Partial<Credentials>
    if (typeof created.id !== 'string' || typeof created.editToken !== 'string') throw new ApiRequestError(res.status, 'Unexpected server response')
    this.storage.setItem(API_CREDENTIALS_KEY, JSON.stringify({ id: created.id, editToken: created.editToken }))
  }

  async clear(): Promise<void> {
    const creds = readCredentials(this.storage)
    if (!creds) return
    const res = await this.request('DELETE', `/api/profiles/${encodeURIComponent(creds.id)}`, undefined, creds.editToken)
    if (res.ok || res.status === 404 || res.status === 403) this.storage.removeItem(API_CREDENTIALS_KEY)
    else throw new ApiRequestError(res.status, 'Could not delete the profile')
  }
}
