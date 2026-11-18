import { getApiUrl } from '../api/http'
import { getActiveSession } from '../auth/activeSession'
import { AccountProfileRepository } from './AccountProfileRepository'
import { ApiProfileRepository } from './ApiProfileRepository'
import { FallbackProfileRepository } from './FallbackProfileRepository'
import { LocalStorageProfileRepository, type ProfileRepository } from './ProfileRepository'

let shared: ProfileRepository | null = null
let account: { token: string; repo: ProfileRepository } | null = null

/**
 * The repository for the app, chosen on each call:
 * - signed in: the account's profile on the server, with this device as a backup;
 * - otherwise with VITE_API_URL set: an anonymous server profile with this device as a backup;
 * - otherwise: this device only.
 * The same object is returned while nothing changes, so hooks that depend on it do not reload in a loop.
 */
export function getProfileRepository(): ProfileRepository {
  const apiUrl = getApiUrl()
  const session = apiUrl ? getActiveSession() : null
  if (session) {
    if (account?.token !== session.token) {
      const local = new LocalStorageProfileRepository(window.localStorage, `chromaassist.profile.v1.${session.user.id}`)
      account = {
        token: session.token,
        repo: new FallbackProfileRepository(new AccountProfileRepository(apiUrl, () => getActiveSession()?.token ?? null), local),
      }
    }
    return account.repo
  }
  if (!shared) {
    const local = new LocalStorageProfileRepository()
    shared = apiUrl ? new FallbackProfileRepository(new ApiProfileRepository(apiUrl), local) : local
  }
  return shared
}
