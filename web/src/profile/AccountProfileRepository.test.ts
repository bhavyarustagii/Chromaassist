import { fakeFetch, json } from '../test/fakes'
import { AccountProfileRepository } from './AccountProfileRepository'
import { ApiRequestError } from './ApiProfileRepository'

const profile = { type: 'deutan' as const, severity: 0.5, method: 'calibration' as const, savedAt: '2026-11-01T00:00:00.000Z' }

describe('AccountProfileRepository', () => {
  it('loads, saves and clears the account profile with the Bearer token', async () => {
    const { fetchFn, calls } = fakeFetch(({ method }) =>
      method === 'GET' ? json(200, { type: 'deutan', severity: 0.5, method: 'calibration', updatedAt: profile.savedAt }) : method === 'PUT' ? json(200, {}) : json(204),
    )
    const repo = new AccountProfileRepository('http://api', () => 'tok', fetchFn)
    expect(await repo.load()).toEqual(profile)
    await repo.save(profile)
    await repo.clear()
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['GET http://api/api/me/profile', 'PUT http://api/api/me/profile', 'DELETE http://api/api/me/profile'])
    expect(calls[1].body).toEqual({ type: 'deutan', severity: 0.5, method: 'calibration' })
    expect(calls.every((c) => c.headers.Authorization === 'Bearer tok')).toBe(true)
  })

  it('load gives null for 404 or an invalid body', async () => {
    expect(await new AccountProfileRepository('http://api', () => 't', fakeFetch(() => json(404, {})).fetchFn).load()).toBeNull()
    expect(await new AccountProfileRepository('http://api', () => 't', fakeFetch(() => json(200, { type: 'x' })).fetchFn).load()).toBeNull()
  })

  it('throws ApiRequestError with the server message on client errors', async () => {
    const f = fakeFetch(() => json(401, { error: { message: 'Sign in again.' } })).fetchFn
    const repo = new AccountProfileRepository('http://api', () => 't', f)
    await expect(repo.load()).rejects.toBeInstanceOf(ApiRequestError)
    await expect(repo.save(profile)).rejects.toThrow('Sign in again.')
    await expect(repo.clear()).rejects.toThrow('Sign in again.')
  })
})
