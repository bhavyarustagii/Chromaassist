import { createHash } from 'node:crypto'
import request from 'supertest'
import { makeTestApp } from './testUtils.js'

const valid = { type: 'deutan', severity: 0.6, method: 'calibration' }
const create = (app: Parameters<typeof request>[0], body: object = valid) => request(app).post('/api/profiles').send(body)

describe('health', () => {
  it('GET /api/health returns ok', async () => {
    const { app } = makeTestApp()
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })
})

describe('happy paths', () => {
  it('POST creates a profile and returns id and editToken; only a SHA-256 hash is stored', async () => {
    const { app, db } = makeTestApp()
    const res = await create(app)
    expect(res.status).toBe(201)
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(typeof res.body.editToken).toBe('string')
    expect(res.body.editToken.length).toBeGreaterThanOrEqual(32)
    const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(res.body.id) as { token_hash: string }
    expect(row.token_hash).toBe(createHash('sha256').update(res.body.editToken).digest('hex'))
    expect(JSON.stringify(row)).not.toContain(res.body.editToken)
  })

  it('GET returns the profile without any token information', async () => {
    const { app } = makeTestApp()
    const { body: made } = await create(app)
    const res = await request(app).get(`/api/profiles/${made.id}`)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: made.id, ...valid })
    expect(Object.keys(res.body).sort()).toEqual(['createdAt', 'id', 'method', 'severity', 'type', 'updatedAt'])
    expect(JSON.stringify(res.body)).not.toMatch(/token/i)
  })

  it('PUT updates with the right token, DELETE removes it', async () => {
    const { app } = makeTestApp()
    const { body: made } = await create(app)
    const put = await request(app).put(`/api/profiles/${made.id}`).set('x-edit-token', made.editToken).send({ type: 'protan', severity: 0.2, method: 'manual' })
    expect(put.status).toBe(200)
    expect(put.body).toMatchObject({ type: 'protan', severity: 0.2, method: 'manual' })
    const del = await request(app).delete(`/api/profiles/${made.id}`).set('x-edit-token', made.editToken)
    expect(del.status).toBe(204)
    expect((await request(app).get(`/api/profiles/${made.id}`)).status).toBe(404)
  })

  it('accepts the boundary values 0 and 1 and every type and method', async () => {
    const { app } = makeTestApp()
    for (const type of ['protan', 'deutan', 'tritan', 'normal']) {
      for (const method of ['calibration', 'manual']) {
        expect((await create(app, { type, severity: 0, method })).status).toBe(201)
        expect((await create(app, { type, severity: 1, method })).status).toBe(201)
      }
    }
  })
})

describe('validation', () => {
  const bad: Array<[string, unknown]> = [
    ['severity above 1', { ...valid, severity: 1.01 }],
    ['negative severity', { ...valid, severity: -0.1 }],
    ['severity as string', { ...valid, severity: '0.5' }],
    ['unknown type', { ...valid, type: 'achroma' }],
    ['unknown method', { ...valid, method: 'guess' }],
    ['missing field', { type: 'deutan', severity: 0.5 }],
    ['extra field', { ...valid, admin: true }],
    ['not an object', [1, 2, 3]],
  ]
  it.each(bad)('rejects %s with 400 and the standard error shape', async (_label, body) => {
    const { app } = makeTestApp()
    const res = await request(app).post('/api/profiles').send(body as object)
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_error')
    expect(typeof res.body.error.message).toBe('string')
    expect(Array.isArray(res.body.error.details)).toBe(true)
    expect(JSON.stringify(res.body)).not.toMatch(/stack|at .*\.ts|node_modules/i)
  })

  it('rejects invalid JSON and oversize bodies', async () => {
    const { app } = makeTestApp()
    const badJson = await request(app).post('/api/profiles').set('content-type', 'application/json').send('{"type": ')
    expect(badJson.status).toBe(400)
    expect(badJson.body.error.code).toBe('invalid_json')
    const big = await request(app).post('/api/profiles').send({ ...valid, pad: 'x'.repeat(20_000) })
    expect(big.status).toBe(413)
    expect(big.body.error.code).toBe('payload_too_large')
  })

  it('rejects a body-less POST and validates PUT bodies too', async () => {
    const { app } = makeTestApp()
    expect((await request(app).post('/api/profiles')).status).toBe(400)
    const { body: made } = await create(app)
    const res = await request(app).put(`/api/profiles/${made.id}`).set('x-edit-token', made.editToken).send({ ...valid, severity: 9 })
    expect(res.status).toBe(400)
  })

  it('rejects ids that are not UUIDs, including SQL-looking ones, without touching the database', async () => {
    const { app } = makeTestApp()
    for (const id of ["' OR 1=1 --", '1; DROP TABLE profiles', 'abc']) {
      const res = await request(app).get(`/api/profiles/${encodeURIComponent(id)}`)
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('validation_error')
    }
    expect((await create(app)).status).toBe(201) // table still intact
  })
})

describe('authorisation and lookup', () => {
  it('returns 403 for a wrong token on PUT and DELETE, and leaves the profile unchanged', async () => {
    const { app } = makeTestApp()
    const { body: made } = await create(app)
    const put = await request(app).put(`/api/profiles/${made.id}`).set('x-edit-token', 'wrong').send({ ...valid, severity: 0.1 })
    expect(put.status).toBe(403)
    expect(put.body.error.code).toBe('forbidden')
    const del = await request(app).delete(`/api/profiles/${made.id}`).set('x-edit-token', 'wrong')
    expect(del.status).toBe(403)
    expect((await request(app).get(`/api/profiles/${made.id}`)).body.severity).toBe(0.6)
  })

  it("returns 403 when using another profile's token", async () => {
    const { app } = makeTestApp()
    const a = (await create(app)).body
    const b = (await create(app)).body
    const res = await request(app).delete(`/api/profiles/${a.id}`).set('x-edit-token', b.editToken)
    expect(res.status).toBe(403)
  })

  it('returns 401 when the token header is missing', async () => {
    const { app } = makeTestApp()
    const { body: made } = await create(app)
    const res = await request(app).delete(`/api/profiles/${made.id}`)
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('token_required')
  })

  it('returns 404 for an unknown id on GET, PUT and DELETE, and for unknown routes', async () => {
    const { app } = makeTestApp()
    const id = '11111111-1111-4111-8111-111111111111'
    expect((await request(app).get(`/api/profiles/${id}`)).status).toBe(404)
    expect((await request(app).put(`/api/profiles/${id}`).set('x-edit-token', 'x').send(valid)).status).toBe(404)
    const del = await request(app).delete(`/api/profiles/${id}`).set('x-edit-token', 'x')
    expect(del.status).toBe(404)
    expect(del.body.error.code).toBe('not_found')
    const route = await request(app).get('/api/nope')
    expect(route.status).toBe(404)
    expect(route.body.error.code).toBe('not_found')
  })
})

describe('rate limiting', () => {
  it('returns 429 with the standard error shape after the limit', async () => {
    const { app } = makeTestApp({ rateLimitMax: 3 })
    for (let i = 0; i < 3; i++) expect((await request(app).get('/api/health')).status).toBe(200)
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(429)
    expect(res.body.error.code).toBe('rate_limited')
    expect(res.headers['ratelimit']).toBeDefined()
  })
})

describe('security headers and CORS', () => {
  it('sets helmet headers and hides x-powered-by', async () => {
    const { app } = makeTestApp()
    const res = await request(app).get('/api/health')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-powered-by']).toBeUndefined()
  })
  it('allows listed origins and withholds CORS headers from others', async () => {
    const { app } = makeTestApp({ corsOrigins: ['http://localhost:5173'] })
    const ok = await request(app).get('/api/health').set('Origin', 'http://localhost:5173')
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    const no = await request(app).get('/api/health').set('Origin', 'https://evil.example')
    expect(no.headers['access-control-allow-origin']).toBeUndefined()
  })
  it('answers preflight for the edit-token header from an allowed origin', async () => {
    const { app } = makeTestApp()
    const res = await request(app)
      .options('/api/profiles/abc')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'x-edit-token,content-type')
    expect(res.status).toBe(204)
    expect(res.headers['access-control-allow-headers']?.toLowerCase()).toContain('x-edit-token')
  })
})

describe('error handling', () => {
  it('hides internals on unexpected failures and logs them server-side', async () => {
    const { app, db, errors } = makeTestApp()
    db.close() // every query now throws
    const res = await request(app).get('/api/profiles/11111111-1111-4111-8111-111111111111')
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: { code: 'internal_error', message: 'Something went wrong.' } })
    expect(errors).toHaveLength(1)
  })
})
