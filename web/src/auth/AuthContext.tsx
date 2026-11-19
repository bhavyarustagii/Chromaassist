import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getApiUrl } from '../api/http'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { AuthClient, type AuthUser, type Session } from './AuthClient'
import { getProfileRepository } from '../profile/getProfileRepository'
import { getRecordRepository } from '../records/getRecordRepository'
import { loadStoredSession, setActiveSession, storeSession } from './activeSession'
import { importGuestData, type ImportResult } from './importGuestData'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'

export interface AuthState {
  /** False when the app was built without a server address, so accounts cannot work. */
  available: boolean
  status: AuthStatus
  user: AuthUser | null
  /** What was moved from this device into the account at the last sign-in, or null. */
  imported: ImportResult | null
  dismissImported(): void
  /** `identifier` is a username or an email address. */
  signIn(identifier: string, password: string): Promise<void>
  signUp(username: string, password: string, email?: string): Promise<void>
  signOut(): Promise<void>
  deleteAccount(): Promise<void>
  forgotPassword(email: string): Promise<void>
  resetPassword(token: string, password: string): Promise<void>
  /** Confirms an address from a mailed link. Works signed in or out. */
  verifyEmail(token: string): Promise<void>
  /** Saves an address on the signed-in account. Resolves to whether the confirmation mail went out. */
  setEmail(email: string): Promise<boolean>
  removeEmail(): Promise<void>
  resendVerification(): Promise<boolean>
}

const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

interface Props {
  children: ReactNode
  /** Tests pass a fake client; null means no server. Defaults to the VITE_API_URL server. */
  client?: AuthClient | null
  storage?: Storage
}

export function AuthProvider({ children, client, storage }: Props) {
  const store = storage ?? window.localStorage
  const authClient = useMemo(() => {
    if (client !== undefined) return client
    const url = getApiUrl()
    return url ? new AuthClient(url) : null
  }, [client])

  const [session, setSession] = useState<Session | null>(() => {
    const s = authClient ? loadStoredSession(store) : null
    setActiveSession(s) // before any child reads it
    return s
  })
  const [checked, setChecked] = useState(() => !authClient || session === null)
  const [imported, setImported] = useState<ImportResult | null>(null)

  const apply = useCallback(
    (next: Session | null) => {
      setActiveSession(next)
      storeSession(store, next)
      setSession(next)
    },
    [store],
  )

  // Called right after a sign-in or sign-up, once the new session is the active one.
  const importFromThisDevice = useCallback(async () => {
    const result = await importGuestData({ records: getRecordRepository(), profile: getProfileRepository() })
    setImported(result.records > 0 || result.profile ? result : null)
  }, [])

  // A stored token is only trusted after the server confirms it. If the server is down, stay signed in on this device.
  useEffect(() => {
    if (!authClient || !session || checked) return
    let cancelled = false
    authClient
      .me(session.token)
      .then((user) => {
        if (cancelled) return
        if (user) setSession({ token: session.token, user })
        else apply(null)
      })
      .catch((err: unknown) => {
        if (!(err instanceof ApiUnreachableError)) apply(null)
      })
      .finally(() => {
        if (!cancelled) setChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [authClient, session, checked, apply])

  const value = useMemo<AuthState>(() => {
    const need = (): AuthClient => {
      if (!authClient) throw new Error('Accounts need the ChromaAssist server.')
      return authClient
    }
    return {
      available: authClient !== null,
      status: !checked ? 'loading' : session ? 'signedIn' : 'signedOut',
      user: session?.user ?? null,
      imported,
      dismissImported: () => setImported(null),
      signIn: async (u, p) => {
        apply(await need().login(u, p))
        setChecked(true)
        await importFromThisDevice()
      },
      signUp: async (u, p, email) => {
        apply(await need().register(u, p, email || undefined))
        setChecked(true)
        await importFromThisDevice()
      },
      forgotPassword: (email) => need().forgotPassword(email),
      resetPassword: (token, password) => need().resetPassword(token, password),
      verifyEmail: async (token) => {
        await need().verifyEmail(token)
        if (session) {
          const user = await need().me(session.token).catch(() => null)
          if (user) apply({ token: session.token, user })
        }
      },
      setEmail: async (email) => {
        if (!session) return false
        const { user, mailSent } = await need().setEmail(session.token, email)
        apply({ token: session.token, user })
        return mailSent
      },
      removeEmail: async () => {
        if (!session) return
        await need().removeEmail(session.token)
        apply({ token: session.token, user: { ...session.user, email: null, emailVerified: false, isAdmin: false } })
      },
      resendVerification: async () => (session ? need().resendVerification(session.token) : false),
      signOut: async () => {
        const token = session?.token
        apply(null)
        setImported(null)
        if (token && authClient) await authClient.logout(token).catch(() => undefined) // local sign-out already happened
      },
      deleteAccount: async () => {
        if (!session) return
        await need().deleteAccount(session.token)
        apply(null)
      },
    }
  }, [authClient, session, checked, apply, imported, importFromThisDevice])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
