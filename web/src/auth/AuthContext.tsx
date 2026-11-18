import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getApiUrl } from '../api/http'
import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { AuthClient, type AuthUser, type Session } from './AuthClient'
import { loadStoredSession, setActiveSession, storeSession } from './activeSession'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'

export interface AuthState {
  /** False when the app was built without a server address, so accounts cannot work. */
  available: boolean
  status: AuthStatus
  user: AuthUser | null
  signIn(username: string, password: string): Promise<void>
  signUp(username: string, password: string): Promise<void>
  signOut(): Promise<void>
  deleteAccount(): Promise<void>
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

  const apply = useCallback(
    (next: Session | null) => {
      setActiveSession(next)
      storeSession(store, next)
      setSession(next)
    },
    [store],
  )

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
      signIn: async (u, p) => {
        apply(await need().login(u, p))
        setChecked(true)
      },
      signUp: async (u, p) => {
        apply(await need().register(u, p))
        setChecked(true)
      },
      signOut: async () => {
        const token = session?.token
        apply(null)
        if (token && authClient) await authClient.logout(token).catch(() => undefined) // local sign-out already happened
      },
      deleteAccount: async () => {
        if (!session) return
        await need().deleteAccount(session.token)
        apply(null)
      },
    }
  }, [authClient, session, checked, apply])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
