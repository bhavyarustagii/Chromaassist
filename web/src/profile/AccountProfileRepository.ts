import { apiFetch, readErrorMessage, type FetchLike } from '../api/http'
import { ApiRequestError } from './ApiProfileRepository'
import { isStoredProfile, type ProfileRepository, type StoredProfile } from './ProfileRepository'

/** The profile saved on the signed-in account (one per user). */
export class AccountProfileRepository implements ProfileRepository {
  private readonly baseUrl: string
  private readonly getToken: () => string | null
  private readonly fetchFn?: FetchLike

  constructor(baseUrl: string, getToken: () => string | null, fetchFn?: FetchLike) {
    this.baseUrl = baseUrl
    this.getToken = getToken
    this.fetchFn = fetchFn
  }

  private call(method: string, body?: unknown): Promise<Response> {
    return apiFetch({ baseUrl: this.baseUrl, method, path: '/api/me/profile', body, token: this.getToken(), fetchFn: this.fetchFn })
  }

  async load(): Promise<StoredProfile | null> {
    const res = await this.call('GET')
    if (res.status === 404) return null
    if (!res.ok) throw new ApiRequestError(res.status, await readErrorMessage(res, 'Could not load the profile'))
    const d = (await res.json()) as { type?: unknown; severity?: unknown; method?: unknown; updatedAt?: unknown }
    const profile = { type: d.type, severity: d.severity, method: d.method, savedAt: d.updatedAt }
    return isStoredProfile(profile) ? profile : null
  }

  async save(profile: StoredProfile): Promise<void> {
    const res = await this.call('PUT', { type: profile.type, severity: profile.severity, method: profile.method })
    if (!res.ok) throw new ApiRequestError(res.status, await readErrorMessage(res, 'Could not save the profile'))
  }

  async clear(): Promise<void> {
    const res = await this.call('DELETE')
    if (!res.ok) throw new ApiRequestError(res.status, await readErrorMessage(res, 'Could not delete the profile'))
  }
}
