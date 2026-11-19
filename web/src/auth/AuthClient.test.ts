import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { fakeFetch, json } from '../test/fakes'
import { AuthClient, AuthRequestError } from './AuthClient'

const session = { token: 't0k', user: { id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false } }

describe('AuthClient', () => {
  it('registers and logs in, posting the credentials', async () => {
    const { fetchFn, calls } = fakeFetch(() => json(200, session))
    const client = new AuthClient('http://api', fetchFn)
    expect(await client.register('bhavya', 'long enough pw')).toEqual(session)
    expect(await client.login('bhavya', 'long enough pw')).toEqual(session)
    expect(calls.map((c) => c.url)).toEqual(['http://api/api/auth/register', 'http://api/api/auth/login'])
    expect(calls[0].body).toEqual({ username: 'bhavya', password: 'long enough pw' })
  })

  it('turns a refusal into AuthRequestError with the server message', async () => {
    const { fetchFn } = fakeFetch(() => json(401, { error: { message: 'Wrong username or password.' } }))
    const err = await new AuthClient('http://api', fetchFn).login('a', 'b').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AuthRequestError)
    expect((err as AuthRequestError).message).toBe('Wrong username or password.')
    expect((err as AuthRequestError).status).toBe(401)
  })

  it('rejects an answer that is not a session', async () => {
    const { fetchFn } = fakeFetch(() => json(200, { hello: 'world' }))
    await expect(new AuthClient('http://api', fetchFn).login('a', 'b')).rejects.toBeInstanceOf(AuthRequestError)
  })

  it('me returns the user, or null on 401', async () => {
    const ok = fakeFetch(() => json(200, { user: session.user }))
    expect(await new AuthClient('http://api', ok.fetchFn).me('t')).toEqual(session.user)
    expect(ok.calls[0].headers.Authorization).toBe('Bearer t')
    expect(await new AuthClient('http://api', fakeFetch(() => json(401, {})).fetchFn).me('t')).toBeNull()
    expect(await new AuthClient('http://api', fakeFetch(() => json(200, { user: 3 })).fetchFn).me('t')).toBeNull()
    await expect(new AuthClient('http://api', fakeFetch(() => json(429, {})).fetchFn).me('t')).rejects.toBeInstanceOf(AuthRequestError)
  })

  it('logout and deleteAccount call the right routes', async () => {
    const { fetchFn, calls } = fakeFetch(() => json(204))
    const client = new AuthClient('http://api', fetchFn)
    await client.logout('t')
    await client.deleteAccount('t')
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST http://api/api/auth/logout', 'DELETE http://api/api/auth/me'])
    await expect(new AuthClient('http://api', fakeFetch(() => json(403, {})).fetchFn).deleteAccount('t')).rejects.toBeInstanceOf(AuthRequestError)
  })

  it('reports an unreachable server', async () => {
    const client = new AuthClient('http://api', () => Promise.reject(new TypeError('down')))
    await expect(client.login('a', 'b')).rejects.toBeInstanceOf(ApiUnreachableError)
  })
})

describe('AuthClient email calls', () => {
  const client = (handler: Parameters<typeof fakeFetch>[0]) => {
    const f = fakeFetch(handler)
    return { c: new AuthClient('http://api', f.fetchFn), calls: f.calls }
  }
  const withMail = { id: 'u1', username: 'bhavya', email: 'b@example.com', emailVerified: true, isAdmin: false }

  it('register sends the email only when given', async () => {
    const { c, calls } = client(() => json(201, { token: 't', user: withMail }))
    const s = await c.register('bhavya', 'long enough pw', 'b@example.com')
    expect(calls[0].body).toEqual({ username: 'bhavya', password: 'long enough pw', email: 'b@example.com' })
    expect(s.user).toEqual(withMail)
    await c.register('bhavya', 'long enough pw')
    expect(calls[1].body).toEqual({ username: 'bhavya', password: 'long enough pw' })
  })

  it('reads a user without email fields as having no email', async () => {
    const { c } = client(() => json(200, { user: { id: 'u1', username: 'bhavya' } }))
    expect(await c.me('t')).toEqual({ id: 'u1', username: 'bhavya', email: null, emailVerified: false, isAdmin: false })
  })

  it('forgot, reset and verify post to the right paths', async () => {
    const { c, calls } = client(() => json(200, { ok: true }))
    await c.forgotPassword('b@example.com')
    await c.resetPassword('tok', 'new password!')
    await c.verifyEmail('tok2')
    expect(calls.map((x) => [x.method, x.url, x.body])).toEqual([
      ['POST', 'http://api/api/auth/forgot-password', { email: 'b@example.com' }],
      ['POST', 'http://api/api/auth/reset-password', { token: 'tok', password: 'new password!' }],
      ['POST', 'http://api/api/auth/verify-email', { token: 'tok2' }],
    ])
  })

  it('reset and verify surface the server message', async () => {
    const { c } = client(() => json(400, { error: { message: 'This link has expired.' } }))
    await expect(c.resetPassword('t', 'pw pw pw pw')).rejects.toThrow('This link has expired.')
    await expect(c.verifyEmail('t')).rejects.toMatchObject({ status: 400 })
  })

  it('setEmail, removeEmail and resendVerification use the session token', async () => {
    const { c, calls } = client((call) => {
      if (call.method === 'DELETE') return json(204)
      if (call.url.endsWith('/resend')) return json(200, { mailSent: false })
      return json(200, { user: withMail, mailSent: true })
    })
    expect(await c.setEmail('tok', 'b@example.com')).toEqual({ user: withMail, mailSent: true })
    await c.removeEmail('tok')
    expect(await c.resendVerification('tok')).toBe(false)
    expect(calls.every((x) => x.headers.Authorization === 'Bearer tok')).toBe(true)
    expect(calls.map((x) => x.url)).toEqual(['http://api/api/me/email', 'http://api/api/me/email', 'http://api/api/me/email/resend'])
  })

  it('setEmail rejects a malformed answer and a refusal', async () => {
    await expect(client(() => json(200, {})).c.setEmail('t', 'a@b.co')).rejects.toThrow('Unexpected answer')
    await expect(client(() => json(409, { error: { message: 'That email is already used.' } })).c.setEmail('t', 'a@b.co')).rejects.toThrow('already used')
  })
})
