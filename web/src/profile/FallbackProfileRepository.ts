import { ApiUnreachableError, type ApiProfileRepository } from './ApiProfileRepository'
import type { ProfileRepository, StorageMode, StoredProfile } from './ProfileRepository'

/**
 * Prefers the server, keeps a copy on this device, and quietly switches to the device copy when the
 * server is unreachable. `mode` says where the last operation really happened.
 */
export class FallbackProfileRepository implements ProfileRepository {
  mode: StorageMode = 'local'
  private readonly primary: ApiProfileRepository
  private readonly local: ProfileRepository

  constructor(primary: ApiProfileRepository, local: ProfileRepository) {
    this.primary = primary
    this.local = local
  }

  async load(): Promise<StoredProfile | null> {
    try {
      const fromServer = await this.primary.load()
      if (fromServer) {
        this.mode = 'server'
        await this.local.save(fromServer).catch(() => undefined) // refresh the offline copy
        return fromServer
      }
    } catch (err) {
      if (!(err instanceof ApiUnreachableError)) throw err
    }
    // No server profile (or server unreachable): use whatever this device has.
    this.mode = 'local'
    return this.local.load()
  }

  async save(profile: StoredProfile): Promise<void> {
    await this.local.save(profile) // always keep the device copy, so nothing is lost offline
    try {
      await this.primary.save(profile)
      this.mode = 'server'
    } catch (err) {
      if (!(err instanceof ApiUnreachableError)) throw err
      this.mode = 'local'
    }
  }

  async clear(): Promise<void> {
    await this.local.clear()
    try {
      await this.primary.clear()
    } catch (err) {
      if (!(err instanceof ApiUnreachableError)) throw err
    }
  }
}
