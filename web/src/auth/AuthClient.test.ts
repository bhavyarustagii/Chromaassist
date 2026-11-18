import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { fakeFetch, json } from '../test/fakes'
import { AuthClient, AuthRequestError } from './AuthClient'

const session = { token: 't0k', user: { id: 'u1', username: 'bhavya' } }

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
