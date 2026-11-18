import { apiFetch, readErrorMessage, type FetchLike } from '../api/http'

export interface AuthUser {
  id: string
  username: string
}

export interface Session {
  token: string
  user: AuthUser
}

/** The server refused the request (wrong password, name taken, rate limited...). The message is safe to show. */
export class AuthRequestError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'AuthRequestError'
    this.status = status
  }
}

const isUser = (v: unknown): v is AuthUser =>
  typeof v === 'object' && v !== null && typeof (v as AuthUser).id === 'string' && typeof (v as AuthUser).username === 'string'

const isSession = (v: unknown): v is Session =>
  typeof v === 'object' && v !== null && typeof (v as Session).token === 'string' && isUser((v as Session).user)

export class AuthClient {
  private readonly baseUrl: string
  private readonly fetchFn?: FetchLike

  constructor(baseUrl: string, fetchFn?: FetchLike) {
    this.baseUrl = baseUrl
    this.fetchFn = fetchFn
  }

  private async credentials(path: string, username: string, password: string, fallback: string): Promise<Session> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method: 'POST', path, body: { username, password }, fetchFn: this.fetchFn })
    if (!res.ok) throw new AuthRequestError(res.status, await readErrorMessage(res, fallback))
    const data: unknown = await res.json()
    if (!isSession(data)) throw new AuthRequestError(res.status, 'Unexpected answer from the server.')
    return data
  }

  register(username: string, password: string): Promise<Session> {
    return this.credentials('/api/auth/register', username, password, 'Could not create the account.')
  }

  login(username: string, password: string): Promise<Session> {
    return this.credentials('/api/auth/login', username, password, 'Could not sign in.')
  }

  /** The user for a token, or null when the server no longer accepts it. */
  async me(token: string): Promise<AuthUser | null> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method: 'GET', path: '/api/auth/me', token, fetchFn: this.fetchFn })
    if (res.status === 401) return null
    if (!res.ok) throw new AuthRequestError(res.status, await readErrorMessage(res, 'Could not check the session.'))
    const data = (await res.json()) as { user?: unknown }
    return isUser(data.user) ? data.user : null
  }

  async logout(token: string): Promise<void> {
    await apiFetch({ baseUrl: this.baseUrl, method: 'POST', path: '/api/auth/logout', token, fetchFn: this.fetchFn })
  }

  async deleteAccount(token: string): Promise<void> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method: 'DELETE', path: '/api/auth/me', token, fetchFn: this.fetchFn })
    if (!res.ok && res.status !== 401) throw new AuthRequestError(res.status, await readErrorMessage(res, 'Could not delete the account.'))
  }
}
