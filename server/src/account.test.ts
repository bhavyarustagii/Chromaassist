import request from 'supertest'
import { openDb } from './db.js'
import { hashPassword, verifyPassword } from './passwords.js'
import { makeTestApp } from './testUtils.js'

type App = Parameters<typeof request>[0]
const creds = { username: 'Bhavya', password: 'correct horse battery' }
const register = (app: App, body: object = creds) => request(app).post('/api/auth/register').send(body)
const login = (app: App, body: object = creds) => request(app).post('/api/auth/login').send(body)
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

const record = {
  status: 'ok',
  type: 'deutan',
  severity: 0.62,
  thresholds: { L: 0.03, M: 0.09, S: 0.06 },
  severities: { L: 0, M: 0.62, S: 0 },
  trials: 70,
  durationSec: 140,
}

describe('passwords', () => {
  it('hashes with a random salt and verifies', async () => {
    const a = await hashPassword('secret-password')
    const b = await hashPassword('secret-password')
    expect(a).not.toBe(b)
    expect(a.startsWith('scrypt$')).toBe(true)
    expect(await verifyPassword('secret-password', a)).toBe(true)
    expect(await verifyPassword('wrong-password', a)).toBe(false)
  })
  it('rejects a malformed stored hash', async () => {
    expect(await verifyPassword('x', 'nonsense')).toBe(false)
  })
})

describe('register and login', () => {
  it('registers, stores only a scrypt hash, and returns a token', async () => {
    const { app, db } = makeTestApp()
    const res = await register(app)
    expect(res.status).toBe(201)
    expect(res.body.user.username).toBe('Bhavya')
    expect(typeof res.body.token).toBe('string')
    const row = db.prepare('SELECT * FROM users').get() as { password_hash: string }
    expect(row.password_hash.startsWith('scrypt$')).toBe(true)
    expect(JSON.stringify(row)).not.toContain(creds.password)
    expect(JSON.stringify(res.body)).not.toMatch(/hash|scrypt/i)
  })

  it('treats usernames as case-insensitive and rejects a duplicate', async () => {
    const { app } = makeTestApp()
    await register(app)
    const dup = await register(app, { username: 'BHAVYA', password: 'another password' })
    expect(dup.status).toBe(409)
    expect(dup.body.error.code).toBe('username_taken')
    expect((await login(app, { username: 'bhavya', password: creds.password })).status).toBe(200)
  })

  it('validates username and password', async () => {
    const { app } = makeTestApp()
    expect((await register(app, { username: 'a', password: 'long enough pw' })).status).toBe(400)
    expect((await register(app, { username: 'bad name!', password: 'long enough pw' })).status).toBe(400)
    expect((await register(app, { username: 'okname', password: 'short' })).status).toBe(400)
    expect((await register(app, { username: 'okname', password: 'long enough pw', extra: 1 })).status).toBe(400)
  })

  it('logs in with the right password and gives one error for a wrong password or unknown user', async () => {
    const { app } = makeTestApp()
    await register(app)
    expect((await login(app)).status).toBe(200)
    const wrong = await login(app, { username: 'Bhavya', password: 'not the password' })
    const unknown = await login(app, { username: 'nobody', password: 'not the password' })
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(wrong.body).toEqual(unknown.body)
  })

  it('me needs a valid token; logout ends the session', async () => {
    const { app } = makeTestApp()
    const { body } = await register(app)
    expect((await request(app).get('/api/auth/me')).status).toBe(401)
    expect((await request(app).get('/api/auth/me').set(bearer('bogus'))).status).toBe(401)
    const me = await request(app).get('/api/auth/me').set(bearer(body.token))
    expect(me.status).toBe(200)
    expect(me.body.user.username).toBe('Bhavya')
    expect((await request(app).post('/api/auth/logout').set(bearer(body.token))).status).toBe(204)
    expect((await request(app).get('/api/auth/me').set(bearer(body.token))).status).toBe(401)
  })

  it('rejects an expired session', async () => {
    const { app, db } = makeTestApp({ sessionDays: 1 })
    const { body } = await register(app)
    db.prepare('UPDATE sessions SET expires_at = ?').run('2000-01-01T00:00:00.000Z')
    expect((await request(app).get('/api/auth/me').set(bearer(body.token))).status).toBe(401)
    expect(db.prepare('SELECT COUNT(*) AS n FROM sessions').get()).toEqual({ n: 0 })
  })

  it('rate limits sign-in attempts', async () => {
    const { app } = makeTestApp({ authRateLimitMax: 3 })
    const codes: number[] = []
    for (let i = 0; i < 5; i++) codes.push((await login(app, { username: 'nobody', password: 'whatever pw' })).status)
    expect(codes.slice(0, 3)).toEqual([401, 401, 401])
    expect(codes.at(-1)).toBe(429)
  })

  it('deleting the account removes its records and sessions', async () => {
    const { app, db } = makeTestApp()
    const { body } = await register(app)
    await request(app).post('/api/records').set(bearer(body.token)).send(record)
    expect((await request(app).delete('/api/auth/me').set(bearer(body.token))).status).toBe(204)
    for (const t of ['users', 'sessions', 'calibration_records']) {
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()).toEqual({ n: 0 })
    }
  })
})

describe('account profile', () => {
  it('404 before saving, then PUT and GET round trip, then DELETE', async () => {
    const { app } = makeTestApp()
    const { body } = await register(app)
    const h = bearer(body.token)
    expect((await request(app).get('/api/me/profile').set(h)).status).toBe(404)
    const put = await request(app).put('/api/me/profile').set(h).send({ type: 'deutan', severity: 0.5, method: 'calibration' })
    expect(put.status).toBe(200)
    expect(put.body).toMatchObject({ type: 'deutan', severity: 0.5, method: 'calibration' })
    expect((await request(app).get('/api/me/profile').set(h)).body.type).toBe('deutan')
    expect((await request(app).put('/api/me/profile').set(h).send({ type: 'x', severity: 2, method: 'calibration' })).status).toBe(400)
    expect((await request(app).delete('/api/me/profile').set(h)).status).toBe(204)
    expect((await request(app).get('/api/me/profile').set(h)).status).toBe(404)
  })
  it('requires a session', async () => {
    const { app } = makeTestApp()
    expect((await request(app).get('/api/me/profile')).status).toBe(401)
  })
})

describe('calibration records', () => {
  it('adds, lists newest first, deletes one, clears all', async () => {
    const { app } = makeTestApp()
    const { body } = await register(app)
    const h = bearer(body.token)
    const a = await request(app).post('/api/records').set(h).send({ ...record, takenAt: '2026-11-01T10:00:00.000Z' })
    const b = await request(app).post('/api/records').set(h).send({ ...record, takenAt: '2026-11-02T10:00:00.000Z', type: 'normal', severity: 0 })
    expect(a.status).toBe(201)
    expect(a.body.thresholds).toEqual(record.thresholds)
    const list = await request(app).get('/api/records').set(h)
    expect(list.body.records.map((r: { id: string }) => r.id)).toEqual([b.body.id, a.body.id])
    expect((await request(app).delete(`/api/records/${a.body.id}`).set(h)).status).toBe(204)
    expect((await request(app).delete(`/api/records/${a.body.id}`).set(h)).status).toBe(404)
    expect((await request(app).get('/api/records').set(h)).body.records).toHaveLength(1)
    expect((await request(app).delete('/api/records').set(h)).status).toBe(204)
    expect((await request(app).get('/api/records').set(h)).body.records).toHaveLength(0)
  })

  it('stores an inconclusive run with no type', async () => {
    const { app } = makeTestApp()
    const { body } = await register(app)
    const res = await request(app).post('/api/records').set(bearer(body.token)).send({ ...record, status: 'inconclusive', type: null, severity: null, durationSec: null })
    expect(res.status).toBe(201)
    expect(res.body.type).toBeNull()
  })

  it('validates the body', async () => {
    const { app } = makeTestApp()
    const { body } = await register(app)
    const h = bearer(body.token)
    expect((await request(app).post('/api/records').set(h).send({ ...record, severity: 3 })).status).toBe(400)
    expect((await request(app).post('/api/records').set(h).send({ ...record, trials: -1 })).status).toBe(400)
    expect((await request(app).post('/api/records').set(h).send({ ...record, takenAt: 'yesterday' })).status).toBe(400)
    expect((await request(app).delete('/api/records/not-a-uuid').set(h)).status).toBe(400)
  })

  it('keeps each user’s records private', async () => {
    const { app } = makeTestApp()
    const a = (await register(app)).body
    const b = (await register(app, { username: 'second', password: 'second password' })).body
    const rec = await request(app).post('/api/records').set(bearer(a.token)).send(record)
    expect((await request(app).get('/api/records').set(bearer(b.token))).body.records).toHaveLength(0)
    expect((await request(app).delete(`/api/records/${rec.body.id}`).set(bearer(b.token))).status).toBe(404)
    expect((await request(app).get('/api/records').set(bearer(a.token))).body.records).toHaveLength(1)
  })

  it('requires a session', async () => {
    const { app } = makeTestApp()
    expect((await request(app).get('/api/records')).status).toBe(401)
    expect((await request(app).post('/api/records').send(record)).status).toBe(401)
  })
})

describe('persistence', () => {
  it('data survives closing and reopening the database file', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { createApp } = await import('./app.js')
    const { testConfig } = await import('./testUtils.js')
    const dir = mkdtempSync(join(tmpdir(), 'chroma-'))
    const file = join(dir, 'sub', 'test.db')
    try {
      const db1 = openDb(file)
      const app1 = createApp({ db: db1, config: testConfig(), logger: { error: () => undefined } })
      const { body } = await register(app1)
      await request(app1).post('/api/records').set(bearer(body.token)).send(record)
      db1.close()

      const db2 = openDb(file)
      const app2 = createApp({ db: db2, config: testConfig(), logger: { error: () => undefined } })
      const again = await login(app2)
      expect(again.status).toBe(200)
      expect((await request(app2).get('/api/records').set(bearer(again.body.token))).body.records).toHaveLength(1)
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
