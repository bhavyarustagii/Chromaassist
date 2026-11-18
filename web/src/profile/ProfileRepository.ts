import type { CvdType } from '../core/Recolourer'

export type ProfileMethod = 'calibration' | 'manual'

export interface StoredProfile {
  type: CvdType
  /** 0..1 */
  severity: number
  method: ProfileMethod
  /** ISO timestamp */
  savedAt: string
}

export interface ProfileRepository {
  load(): Promise<StoredProfile | null>
  save(profile: StoredProfile): Promise<void>
  clear(): Promise<void>
}

const TYPES: readonly string[] = ['protan', 'deutan', 'tritan', 'normal']

export function isStoredProfile(v: unknown): v is StoredProfile {
  if (typeof v !== 'object' || v === null) return false
  const p = v as Record<string, unknown>
  return (
    typeof p.type === 'string' &&
    TYPES.includes(p.type) &&
    typeof p.severity === 'number' &&
    p.severity >= 0 &&
    p.severity <= 1 &&
    (p.method === 'calibration' || p.method === 'manual') &&
    typeof p.savedAt === 'string'
  )
}

/** Test double and fallback: keeps the profile in memory only. */
export class InMemoryProfileRepository implements ProfileRepository {
  private profile: StoredProfile | null = null

  async load(): Promise<StoredProfile | null> {
    return this.profile
  }
  async save(profile: StoredProfile): Promise<void> {
    this.profile = profile
  }
  async clear(): Promise<void> {
    this.profile = null
  }
}

export const PROFILE_STORAGE_KEY = 'chromaassist.profile.v1'

/** Real implementation backed by window.localStorage. Corrupt or missing data loads as null. */
export class LocalStorageProfileRepository implements ProfileRepository {
  private readonly storage: Storage
  private readonly key: string

  constructor(storage: Storage = window.localStorage, key: string = PROFILE_STORAGE_KEY) {
    this.storage = storage
    this.key = key
  }

  async load(): Promise<StoredProfile | null> {
    try {
      const raw = this.storage.getItem(this.key)
      if (!raw) return null
      const parsed: unknown = JSON.parse(raw)
      return isStoredProfile(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  async save(profile: StoredProfile): Promise<void> {
    this.storage.setItem(this.key, JSON.stringify(profile))
  }
  async clear(): Promise<void> {
    this.storage.removeItem(this.key)
  }
}

let shared: ProfileRepository | null = null
/** One shared repository for the app (lazy, so tests without localStorage still import cleanly). */
export function getProfileRepository(): ProfileRepository {
  if (!shared) shared = new LocalStorageProfileRepository()
  return shared
}
