import { ApiProfileRepository, ApiRequestError, ApiUnreachableError, API_CREDENTIALS_KEY } from './ApiProfileRepository'
import { FallbackProfileRepository } from './FallbackProfileRepository'
import { InMemoryProfileRepository, type StoredProfile } from './ProfileRepository'

const sample: StoredProfile = { type: 'deutan', severity: 0.6, method: 'calibration', savedAt: '2026-11-19T00:00:00.000Z' }
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

interface Call { method: string; url: string; headers: Record<string, string>; body: unknown }

/** Tiny in-memory fake of the server API, enough for the client's behaviour. */
function fakeServer() {
  const calls: Call[] = []
  let profile: { type: string; severity: number; method: string; updatedAt: string } | null = null
  let token = 'tok-1'
  const state = { down: false, id: 'id-1' }
  const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET'
    calls.push({ method, url, headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body ? JSON.parse(init.body as string) : undefined })
    if (state.down) throw new TypeError('Failed to fetch')
    const headers = (init?.headers ?? {}) as Record<string, string>
    if (method === 'POST') {
      const b = JSON.parse(init!.body as string)
      profile = { ...b, updatedAt: '2026-11-19T01:00:00.000Z' }
      token = `tok-${calls.length}`
      return json(201, { id: state.id, editToken: token })
    }
    if (!profile) return json(404, { error: { code: 'not_found', message: 'x' } })
    if (method === 'GET') return json(200, { id: state.id, ...profile })
    if (headers['x-edit-token'] !== token) return json(403, { error: { code: 'forbidden', message: 'x' } })
    if (method === 'PUT') { profile = { ...JSON.parse(init!.body as string), updatedAt: '2026-11-19T02:00:00.000Z' }; return json(200, { id: state.id, ...profile }) }
    profile = null
    return new Response(null, { status: 204 })
  }
  return { calls, fetchFn, state, wipe: () => { profile = null } }
}

beforeEach(() => localStorage.clear())

describe('ApiProfileRepository', () => {
  it('first save POSTs and keeps id and token in the browser; later saves PUT with the token', async () => {
    const srv = fakeServer()
    const repo = new ApiProfileRepository('http://api.test/', localStorage, srv.fetchFn)
    expect(repo.hasCredentials()).toBe(false)
    await repo.save(sample)
    expect(srv.calls[0]).toMatchObject({ method: 'POST', url: 'http://api.test/api/profiles', body: { type: 'deutan', severity: 0.6, method: 'calibration' } })
    expect(repo.hasCredentials()).toBe(true)
    await repo.save({ ...sample, severity: 0.2 })
    expect(srv.calls[1].method).toBe('PUT')
    expect(srv.calls[1].url).toBe('http://api.test/api/profiles/id-1')
    expect(srv.calls[1].headers['x-edit-token']).toMatch(/^tok-/)
  })

  it('load maps the server response and returns null without credentials', async () => {
    const srv = fakeServer()
    const repo = new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn)
    expect(await repo.load()).toBeNull()
    expect(srv.calls).toHaveLength(0) // no request without credentials
    await repo.save(sample)
    expect(await repo.load()).toEqual({ type: 'deutan', severity: 0.6, method: 'calibration', savedAt: '2026-11-19T01:00:00.000Z' })
  })

  it('creates a new profile when the server has forgotten the old one (404 on PUT)', async () => {
    const srv = fakeServer()
    const repo = new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn)
    await repo.save(sample)
    srv.wipe()
    await repo.save(sample)
    expect(srv.calls.map((c) => c.method)).toEqual(['POST', 'PUT', 'POST'])
  })

  it('clears stored credentials when load gets 404', async () => {
    const srv = fakeServer()
    const repo = new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn)
    await repo.save(sample)
    srv.wipe()
    expect(await repo.load()).toBeNull()
    expect(localStorage.getItem(API_CREDENTIALS_KEY)).toBeNull()
  })

  it('delete removes the server profile and the credentials', async () => {
    const srv = fakeServer()
    const repo = new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn)
    await repo.save(sample)
    await repo.clear()
    expect(srv.calls[srv.calls.length - 1].method).toBe('DELETE')
    expect(repo.hasCredentials()).toBe(false)
  })

  it('throws ApiUnreachableError on network failure, 5xx and 429, and ApiRequestError on other 4xx', async () => {
    const srv = fakeServer()
    const repo = new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn)
    srv.state.down = true
    await expect(repo.save(sample)).rejects.toBeInstanceOf(ApiUnreachableError)
    const r5 = new ApiProfileRepository('http://api.test', localStorage, async () => json(503))
    await expect(r5.save(sample)).rejects.toBeInstanceOf(ApiUnreachableError)
    const r429 = new ApiProfileRepository('http://api.test', localStorage, async () => json(429))
    await expect(r429.save(sample)).rejects.toBeInstanceOf(ApiUnreachableError)
    const r400 = new ApiProfileRepository('http://api.test', localStorage, async () => json(400, { error: {} }))
    await expect(r400.save(sample)).rejects.toBeInstanceOf(ApiRequestError)
  })

  it('times out slow requests as unreachable', async () => {
    const never = (_u: string, init?: RequestInit) => new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    const repo = new ApiProfileRepository('http://api.test', localStorage, never, 20)
    await expect(repo.save(sample)).rejects.toBeInstanceOf(ApiUnreachableError)
  })
})

describe('FallbackProfileRepository', () => {
  it('saves to the server and the device when the server is up (mode server)', async () => {
    const srv = fakeServer()
    const local = new InMemoryProfileRepository()
    const repo = new FallbackProfileRepository(new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn), local)
    await repo.save(sample)
    expect(repo.mode).toBe('server')
    expect(await local.load()).toEqual(sample)
  })

  it('falls back to the device when the server is unreachable (mode local) and does not lose the profile', async () => {
    const srv = fakeServer()
    srv.state.down = true
    const local = new InMemoryProfileRepository()
    const repo = new FallbackProfileRepository(new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn), local)
    await repo.save(sample)
    expect(repo.mode).toBe('local')
    expect(await repo.load()).toEqual(sample)
    expect(repo.mode).toBe('local')
  })

  it('load prefers the server copy and refreshes the device copy', async () => {
    const srv = fakeServer()
    const local = new InMemoryProfileRepository()
    const api = new ApiProfileRepository('http://api.test', localStorage, srv.fetchFn)
    const repo = new FallbackProfileRepository(api, local)
    await repo.save(sample)
    await api.save({ ...sample, severity: 0.1 }) // changed on the server only
    const loaded = await repo.load()
    expect(loaded?.severity).toBe(0.1)
    expect(repo.mode).toBe('server')
    expect((await local.load())?.severity).toBe(0.1)
  })

  it('does not hide real request errors', async () => {
    const api = new ApiProfileRepository('http://api.test', localStorage, async () => json(400, { error: {} }))
    const repo = new FallbackProfileRepository(api, new InMemoryProfileRepository())
    await expect(repo.save(sample)).rejects.toBeInstanceOf(ApiRequestError)
  })
})
