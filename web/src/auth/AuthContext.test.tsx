import { act, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { fakeFetch, json } from '../test/fakes'
import { AuthClient } from './AuthClient'
import { AuthProvider, useAuth, type AuthState } from './AuthContext'
import { SESSION_STORAGE_KEY, getActiveSession, setActiveSession } from './activeSession'

const session = { token: 'tok', user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } }
const holder: { current: AuthState | null } = { current: null }
const auth = (): AuthState => holder.current as AuthState

function Probe() {
  const a = useAuth()
  useEffect(() => {
    holder.current = a
  })
  return <p>{a.status}:{a.user?.username ?? 'none'}:{String(a.available)}</p>
}

const mount = (client: AuthClient | null) =>
  render(
    <AuthProvider client={client}>
      <Probe />
    </AuthProvider>,
  )

beforeEach(() => {
  window.localStorage.clear()
  setActiveSession(null)
})

describe('AuthProvider', () => {
  it('without a server: accounts are unavailable and the person is signed out', () => {
    mount(null)
    expect(screen.getByText('signedOut:none:false')).toBeInTheDocument()
  })

  it('signIn rejects when no server is configured', async () => {
    mount(null)
    await expect(auth().signIn('a', 'b')).rejects.toThrow(/need the ChromaAssist server/)
    await expect(auth().signUp('a', 'b')).rejects.toThrow()
  })

  it('signs in, stores the session and shares it with the repositories', async () => {
    const { fetchFn } = fakeFetch(() => json(200, session))
    mount(new AuthClient('http://api', fetchFn))
    await act(async () => auth().signIn('bhavya', 'long enough pw'))
    expect(screen.getByText('signedIn:bhavya:true')).toBeInTheDocument()
    expect(getActiveSession()?.token).toBe('tok')
    expect(JSON.parse(window.localStorage.getItem(SESSION_STORAGE_KEY) as string)).toEqual(session)
  })

  it('signUp creates and signs in', async () => {
    const { fetchFn, calls } = fakeFetch(() => json(201, session))
    mount(new AuthClient('http://api', fetchFn))
    await act(async () => auth().signUp('bhavya', 'long enough pw'))
    expect(calls[0].url).toBe('http://api/api/auth/register')
    expect(screen.getByText('signedIn:bhavya:true')).toBeInTheDocument()
  })

  it('a failed sign-in leaves the person signed out', async () => {
    const { fetchFn } = fakeFetch(() => json(401, { error: { message: 'Wrong username or password.' } }))
    mount(new AuthClient('http://api', fetchFn))
    await expect(act(async () => auth().signIn('a', 'b'))).rejects.toThrow('Wrong username or password.')
    expect(screen.getByText('signedOut:none:true')).toBeInTheDocument()
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('restores a stored session after the server confirms it (this is what survives closing the app)', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    const { fetchFn, calls } = fakeFetch(() => json(200, { user: session.user }))
    mount(new AuthClient('http://api', fetchFn))
    expect(screen.getByText('loading:bhavya:true')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('signedIn:bhavya:true')).toBeInTheDocument())
    expect(calls[0].headers.Authorization).toBe('Bearer tok')
    expect(getActiveSession()?.token).toBe('tok')
  })

  it('drops a stored session the server no longer accepts', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    const { fetchFn } = fakeFetch(() => json(401, {}))
    mount(new AuthClient('http://api', fetchFn))
    await waitFor(() => expect(screen.getByText('signedOut:none:true')).toBeInTheDocument())
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(getActiveSession()).toBeNull()
  })

  it('stays signed in on this device when the server cannot be reached', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    mount(new AuthClient('http://api', () => Promise.reject(new TypeError('down'))))
    await waitFor(() => expect(screen.getByText('signedIn:bhavya:true')).toBeInTheDocument())
  })

  it('drops the session on an unexpected server error answer', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    const { fetchFn } = fakeFetch(() => json(429, {}))
    mount(new AuthClient('http://api', fetchFn))
    await waitFor(() => expect(screen.getByText('signedOut:none:true')).toBeInTheDocument())
  })

  it('ignores a corrupt stored session', () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, '{oops')
    mount(new AuthClient('http://api', fakeFetch(() => json(200, {})).fetchFn))
    expect(screen.getByText('signedOut:none:true')).toBeInTheDocument()
  })

  it('signOut clears everything locally even if the server call fails', async () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
    const { fetchFn, calls } = fakeFetch((c) => (c.url.endsWith('/me') ? json(200, { user: session.user }) : json(500)))
    mount(new AuthClient('http://api', fetchFn))
    await waitFor(() => expect(screen.getByText('signedIn:bhavya:true')).toBeInTheDocument())
    await act(async () => auth().signOut())
    expect(screen.getByText('signedOut:none:true')).toBeInTheDocument()
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(calls.some((c) => c.url.endsWith('/logout'))).toBe(true)
  })

  it('deleteAccount signs out after the server deletes it', async () => {
    const { fetchFn, calls } = fakeFetch((c) => (c.method === 'DELETE' ? json(204) : json(200, session)))
    mount(new AuthClient('http://api', fetchFn))
    await act(async () => auth().signIn('bhavya', 'long enough pw'))
    await act(async () => auth().deleteAccount())
    expect(calls.at(-1)?.method).toBe('DELETE')
    expect(screen.getByText('signedOut:none:true')).toBeInTheDocument()
  })

  it('deleteAccount does nothing when signed out', async () => {
    const { fetchFn, calls } = fakeFetch(() => json(200, {}))
    mount(new AuthClient('http://api', fetchFn))
    await act(async () => auth().deleteAccount())
    expect(calls).toHaveLength(0)
  })

  it('useAuth outside a provider is a programming error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => render(<Probe />)).toThrow(/inside <AuthProvider>/)
    spy.mockRestore()
  })
})
