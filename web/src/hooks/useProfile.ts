import { useEffect, useState } from 'react'
import { getProfileRepository } from '../profile/getProfileRepository'
import type { ProfileRepository, StorageMode, StoredProfile } from '../profile/ProfileRepository'

/** Loads the saved profile once. `loaded` is false until the first read finishes. */
export function useStoredProfile(repo: ProfileRepository = getProfileRepository()): { profile: StoredProfile | null; loaded: boolean; mode: StorageMode } {
  const [state, setState] = useState<{ profile: StoredProfile | null; loaded: boolean; mode: StorageMode }>({ profile: null, loaded: false, mode: 'local' })
  useEffect(() => {
    let cancelled = false
    void repo
      .load()
      .catch(() => null) // a broken server must not break the Live page
      .then((profile) => {
        if (!cancelled) setState({ profile, loaded: true, mode: repo.mode ?? 'local' })
      })
    return () => {
      cancelled = true
    }
  }, [repo])
  return state
}
