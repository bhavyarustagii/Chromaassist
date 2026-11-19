import { apiFetch, readErrorMessage, type FetchLike } from '../api/http'

export interface AuthUser {
  id: string
  username: string
  /** The address on the account, or null when none was added. */
  email: string | null
  emailVerified: boolean
  /** True when the server lists this account as an administrator. The server enforces it; this only shows the page. */
  isAdmin: boolean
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

/** Reads a user from a server answer. Older servers send no email fields, which read as "no email". */
export function parseUser(v: unknown): AuthUser | null {
  if (typeof v !== 'object' || v === null) return null
  const u = v as Record<string, unknown>
  if (typeof u.id !== 'string' || typeof u.username !== 'string') return null
  const email = typeof u.email === 'string' ? u.email : null
  return { id: u.id, username: u.username, email, emailVerified: email !== null && u.emailVerified === true, isAdmin: u.isAdmin === true }
}

function parseSession(v: unknown): Session | null {
  if (typeof v !== 'object' || v === null) return null
  const token = (v as Record<string, unknown>).token
  const user = parseUser((v as Record<string, unknown>).user)
  return typeof token === 'string' && user ? { token, user } : null
}

export interface EmailChange {
  user: AuthUser
  /** False when the account was saved but the confirmation mail could not be sent. */
  mailSent: boolean
}

export class AuthClient {
  private readonly baseUrl: string
  private readonly fetchFn?: FetchLike

  constructor(baseUrl: string, fetchFn?: FetchLike) {
    this.baseUrl = baseUrl
    this.fetchFn = fetchFn
  }

  /** One call; throws AuthRequestError with the server's message for any non-2xx answer. */
  private async call(method: string, path: string, fallback: string, body?: unknown, token?: string): Promise<Response> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method, path, body, token, fetchFn: this.fetchFn })
    if (!res.ok) throw new AuthRequestError(res.status, await readErrorMessage(res, fallback))
    return res
  }

  private async credentials(path: string, body: object, fallback: string): Promise<Session> {
    const res = await this.call('POST', path, fallback, body)
    const session = parseSession(await res.json())
    if (!session) throw new AuthRequestError(res.status, 'Unexpected answer from the server.')
    return session
  }

  register(username: string, password: string, email?: string): Promise<Session> {
    return this.credentials('/api/auth/register', email ? { username, password, email } : { username, password }, 'Could not create the account.')
  }

  /** `identifier` is a username or an email address. */
  login(identifier: string, password: string): Promise<Session> {
    return this.credentials('/api/auth/login', { username: identifier, password }, 'Could not sign in.')
  }

  async forgotPassword(email: string): Promise<void> {
    await this.call('POST', '/api/auth/forgot-password', 'Could not send the reset link.', { email })
  }

  async resetPassword(token: string, password: string): Promise<void> {
    await this.call('POST', '/api/auth/reset-password', 'Could not reset the password.', { token, password })
  }

  async verifyEmail(token: string): Promise<void> {
    await this.call('POST', '/api/auth/verify-email', 'Could not confirm the email address.', { token })
  }

  private async emailChange(res: Response): Promise<EmailChange> {
    const data = (await res.json()) as { user?: unknown; mailSent?: unknown }
    const user = parseUser(data.user)
    if (!user) throw new AuthRequestError(res.status, 'Unexpected answer from the server.')
    return { user, mailSent: data.mailSent === true }
  }

  async setEmail(token: string, email: string): Promise<EmailChange> {
    return this.emailChange(await this.call('PUT', '/api/me/email', 'Could not save the email address.', { email }, token))
  }

  async removeEmail(token: string): Promise<void> {
    await this.call('DELETE', '/api/me/email', 'Could not remove the email address.', undefined, token)
  }

  async resendVerification(token: string): Promise<boolean> {
    const res = await this.call('POST', '/api/me/email/resend', 'Could not send the confirmation mail.', undefined, token)
    return ((await res.json()) as { mailSent?: unknown }).mailSent === true
  }

  /** The user for a token, or null when the server no longer accepts it. */
  async me(token: string): Promise<AuthUser | null> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method: 'GET', path: '/api/auth/me', token, fetchFn: this.fetchFn })
    if (res.status === 401) return null
    if (!res.ok) throw new AuthRequestError(res.status, await readErrorMessage(res, 'Could not check the session.'))
    const data = (await res.json()) as { user?: unknown }
    return parseUser(data.user)
  }

  async logout(token: string): Promise<void> {
    await apiFetch({ baseUrl: this.baseUrl, method: 'POST', path: '/api/auth/logout', token, fetchFn: this.fetchFn })
  }

  async deleteAccount(token: string): Promise<void> {
    const res = await apiFetch({ baseUrl: this.baseUrl, method: 'DELETE', path: '/api/auth/me', token, fetchFn: this.fetchFn })
    if (!res.ok && res.status !== 401) throw new AuthRequestError(res.status, await readErrorMessage(res, 'Could not delete the account.'))
  }
}
