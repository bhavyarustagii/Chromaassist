import { useEffect, useState } from 'react'
import { getProfileRepository, type ProfileRepository, type StoredProfile } from '../profile/ProfileRepository'

/** Loads the saved profile once. `loaded` is false until the first read finishes. */
export function useStoredProfile(repo: ProfileRepository = getProfileRepository()): { profile: StoredProfile | null; loaded: boolean } {
  const [state, setState] = useState<{ profile: StoredProfile | null; loaded: boolean }>({ profile: null, loaded: false })
  useEffect(() => {
    let cancelled = false
    void repo.load().then((profile) => {
      if (!cancelled) setState({ profile, loaded: true })
    })
    return () => {
      cancelled = true
    }
  }, [repo])
  return state
}
