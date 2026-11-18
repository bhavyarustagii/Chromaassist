import type { Session } from './AuthClient'

export const SESSION_STORAGE_KEY = 'chromaassist.session.v1'

let active: Session | null = null

/** The signed-in session, shared with the profile and record repositories. Set by AuthProvider. */
export const getActiveSession = (): Session | null => active
export const setActiveSession = (session: Session | null): void => {
  active = session
}

export function loadStoredSession(storage: Storage): Session | null {
  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Partial<Session>
    if (typeof s.token === 'string' && s.user && typeof s.user.id === 'string' && typeof s.user.username === 'string') return { token: s.token, user: s.user }
  } catch {
    /* corrupt value: treat as signed out */
  }
  return null
}

export function storeSession(storage: Storage, session: Session | null): void {
  try {
    if (session) storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    else storage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    /* storage blocked: the session just lasts until the tab closes */
  }
}
