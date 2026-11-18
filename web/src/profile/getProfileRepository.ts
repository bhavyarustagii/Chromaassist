import { ApiProfileRepository } from './ApiProfileRepository'
import { FallbackProfileRepository } from './FallbackProfileRepository'
import { LocalStorageProfileRepository, type ProfileRepository } from './ProfileRepository'

let shared: ProfileRepository | null = null
/**
 * One shared repository for the app (lazy, so tests without localStorage still import cleanly).
 * With VITE_API_URL set it uses the server and falls back to this device when the server is unreachable.
 */
export function getProfileRepository(): ProfileRepository {
  if (!shared) {
    const local = new LocalStorageProfileRepository()
    const apiUrl = import.meta.env.VITE_API_URL
    shared = apiUrl ? new FallbackProfileRepository(new ApiProfileRepository(apiUrl), local) : local
  }
  return shared
}
