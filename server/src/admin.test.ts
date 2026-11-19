import request from 'supertest'
import { makeTestApp } from './testUtils.js'

type App = Parameters<typeof request>[0]
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` })
const body = (n: number) => ({ status: 'ok', type: 'deutan', severity: 0.5, thresholds: { L: 0.03, M: 0.09, S: 0.06 }, severities: { L: 0, M: 0.5, S: 0 }, trials: n })

async function signUp(app: App, username: string) {
  const res = await request(app).post('/api/auth/register').send({ username, password: 'long enough pw' })
  return res.body as { token: string; user: { id: string; isAdmin: boolean } }
}

async function setup() {
  const t = makeTestApp({ adminUsernames: ['boss'] })
  const admin = await signUp(t.app, 'Boss') // matching ignores case
  const a = await signUp(t.app, 'alice')
  const b = await signUp(t.app, 'bob')
  await request(t.app).post('/api/records').set(bearer(a.token)).send(body(70))
  await request(t.app).post('/api/records').set(bearer(a.token)).send(body(71))
  await request(t.app).post('/api/records').set(bearer(b.token)).send(body(80))
  await request(t.app).put('/api/me/profile').set(bearer(b.token)).send({ type: 'protan', severity: 0.7, method: 'calibration' })
  return { ...t, admin, a, b }
}

describe('admin role', () => {
  it('is reported on the user, only for listed usernames', async () => {
    const { app, admin, a } = await setup()
    expect(admin.user.isAdmin).toBe(true)
    expect(a.user.isAdmin).toBe(false)
    const me = await request(app).get('/api/auth/me').set(bearer(admin.token))
    expect(me.body.user.isAdmin).toBe(true)
  })

  it('lists every account with its profile and test count, without emails or hashes', async () => {
    const { app, admin } = await setup()
    const res = await request(app).get('/api/admin/users').set(bearer(admin.token))
    expect(res.status).toBe(200)
    const byName = Object.fromEntries((res.body.users as { username: string }[]).map((u) => [u.username, u]))
    expect(byName.alice).toMatchObject({ recordCount: 2, profile: null })
    expect(byName.bob).toMatchObject({ recordCount: 1, profile: { type: 'protan', severity: 0.7, method: 'calibration' } })
    expect(byName.Boss).toMatchObject({ recordCount: 0, lastTestAt: null })
    expect(JSON.stringify(res.body)).not.toMatch(/password|email|scrypt/i)
  })

  it('returns records from all accounts with the owner named, or from one account', async () => {
    const { app, admin, a } = await setup()
    const all = await request(app).get('/api/admin/records').set(bearer(admin.token))
    expect(all.body.records).toHaveLength(3)
    expect(new Set(all.body.records.map((r: { username: string }) => r.username))).toEqual(new Set(['alice', 'bob']))
    const one = await request(app).get(`/api/admin/records?userId=${a.user.id}`).set(bearer(admin.token))
    expect(one.body.records.map((r: { trials: number }) => r.trials).sort()).toEqual([70, 71])
    expect((await request(app).get('/api/admin/records?userId=nope').set(bearer(admin.token))).status).toBe(400)
  })

  it('refuses ordinary users and signed-out visitors', async () => {
    const { app, a } = await setup()
    for (const path of ['/api/admin/users', '/api/admin/records']) {
      const denied = await request(app).get(path).set(bearer(a.token))
      expect(denied.status).toBe(403)
      expect(denied.body.error.code).toBe('admin_only')
      expect((await request(app).get(path)).status).toBe(401)
    }
  })

  it('nobody is admin when no usernames are configured, and the role cannot be claimed in a request', async () => {
    const { app } = makeTestApp()
    const boss = await request(app).post('/api/auth/register').send({ username: 'boss', password: 'long enough pw', isAdmin: true })
    expect(boss.status).toBe(400) // unknown fields are rejected
    const ok = await signUp(app, 'boss')
    expect((await request(app).get('/api/admin/users').set(bearer(ok.token))).status).toBe(403)
  })

  it('is read-only: no admin route changes data', async () => {
    const { app, admin } = await setup()
    expect((await request(app).delete('/api/admin/records').set(bearer(admin.token))).status).toBe(404)
  })
})
