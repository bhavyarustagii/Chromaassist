import { ApiUnreachableError } from '../profile/ApiProfileRepository'
import { fakeFetch, json } from '../test/fakes'
import { apiFetch, readErrorMessage } from './http'

describe('apiFetch', () => {
  it('sends JSON and the Bearer token', async () => {
    const { fetchFn, calls } = fakeFetch(() => json(200, {}))
    await apiFetch({ baseUrl: 'http://x', method: 'POST', path: '/a', body: { k: 1 }, token: 'tok', fetchFn })
    expect(calls[0]).toMatchObject({ url: 'http://x/a', method: 'POST', body: { k: 1 } })
    expect(calls[0].headers.Authorization).toBe('Bearer tok')
    expect(calls[0].headers['Content-Type']).toBe('application/json')
  })

  it('omits auth and content-type headers when there is no token or body', async () => {
    const { fetchFn, calls } = fakeFetch(() => json(200, {}))
    await apiFetch({ baseUrl: 'http://x', method: 'GET', path: '/a', fetchFn })
    expect(calls[0].headers).toEqual({})
  })

  it('returns 4xx answers for the caller to read', async () => {
    const { fetchFn } = fakeFetch(() => json(401, { error: { message: 'no' } }))
    expect((await apiFetch({ baseUrl: 'http://x', method: 'GET', path: '/a', fetchFn })).status).toBe(401)
  })

  it('throws ApiUnreachableError for 5xx and for network failures', async () => {
    const down = fakeFetch(() => json(503))
    await expect(apiFetch({ baseUrl: 'http://x', method: 'GET', path: '/a', fetchFn: down.fetchFn })).rejects.toBeInstanceOf(ApiUnreachableError)
    await expect(
      apiFetch({ baseUrl: 'http://x', method: 'GET', path: '/a', fetchFn: () => Promise.reject(new TypeError('fail')) }),
    ).rejects.toBeInstanceOf(ApiUnreachableError)
  })

  it('times out', async () => {
    const hang = (_u: string, init?: RequestInit) =>
      new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    await expect(apiFetch({ baseUrl: 'http://x', method: 'GET', path: '/a', fetchFn: hang, timeoutMs: 10 })).rejects.toBeInstanceOf(ApiUnreachableError)
  })
})

describe('readErrorMessage', () => {
  it('uses the server message, else the fallback', async () => {
    expect(await readErrorMessage(json(400, { error: { message: 'Bad name.' } }), 'fallback')).toBe('Bad name.')
    expect(await readErrorMessage(json(400, { nope: 1 }), 'fallback')).toBe('fallback')
    expect(await readErrorMessage(new Response('not json', { status: 400 }), 'fallback')).toBe('fallback')
  })
})
