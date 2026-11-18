import request from 'supertest'
import { openDb } from './db.js'
import { ConsoleMailer, MemoryMailer, ResendMailer, createMailer } from './mailer.js'
import { makeTestApp } from './testUtils.js'

type App = Parameters<typeof request>[0]
const base = { username: 'Bhavya', password: 'correct horse battery' }
const withEmail = { ...base, email: 'Bhavya@Example.com' }
const register = (app: App, body: object = withEmail) => request(app).post('/api/auth/register').send(body)
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` })
const tokenFrom = (text: string): string => decodeURIComponent(/token=([^\s&]+)/.exec(text)?.[1] ?? '')
const lastToken = (m: MemoryMailer): string => tokenFrom(m.sent.at(-1)?.text ?? '')

describe('registering with an email', () => {
  it('stores the email unverified and sends a confirmation link', async () => {
    const { app, mailer } = makeTestApp()
    const res = await register(app)
    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({ username: 'Bhavya', email: 'Bhavya@Example.com', emailVerified: false })
    expect(mailer.sent).toHaveLength(1)
    expect(mailer.sent[0].to).toBe('Bhavya@Example.com')
    expect(mailer.sent[0].text).toMatch(/^.*http:\/\/localhost:5173\/verify-email\?token=/m)
  })

  it('email is optional', async () => {
    const { app, mailer } = makeTestApp()
    const res = await register(app, base)
    expect(res.status).toBe(201)
    expect(res.body.user.email).toBeNull()
    expect(mailer.sent).toHaveLength(0)
  })

  it('rejects an invalid email and a duplicate (ignoring case)', async () => {
    const { app } = makeTestApp()
    expect((await register(app, { ...base, email: 'not-an-email' })).status).toBe(400)
    await register(app)
    const dup = await register(app, { username: 'second', password: 'second password', email: 'bhavya@example.COM' })
    expect(dup.status).toBe(409)
    expect(dup.body.error.code).toBe('email_taken')
  })

  it('still registers when the mail provider is down', async () => {
    const { app, mailer, errors } = makeTestApp()
    mailer.fail = true
    expect((await register(app)).status).toBe(201)
    expect(errors).toHaveLength(1)
  })
})

describe('verifying the email', () => {
  it('a valid link verifies once; reusing it fails', async () => {
    const { app, mailer } = makeTestApp()
    const { body } = await register(app)
    const token = lastToken(mailer)
    expect((await request(app).post('/api/auth/verify-email').send({ token })).status).toBe(200)
    const me = await request(app).get('/api/auth/me').set(bearer(body.token))
    expect(me.body.user.emailVerified).toBe(true)
    const again = await request(app).post('/api/auth/verify-email').send({ token })
    expect(again.status).toBe(400)
    expect(again.body.error.code).toBe('invalid_token')
  })

  it('rejects unknown and expired tokens', async () => {
    const { app, mailer, db } = makeTestApp()
    await register(app)
    expect((await request(app).post('/api/auth/verify-email').send({ token: 'x'.repeat(30) })).status).toBe(400)
    db.prepare('UPDATE email_tokens SET expires_at = ?').run('2000-01-01T00:00:00.000Z')
    expect((await request(app).post('/api/auth/verify-email').send({ token: lastToken(mailer) })).status).toBe(400)
  })

  it('a link for an old address does not verify a changed address', async () => {
    const { app, mailer } = makeTestApp()
    const { body } = await register(app)
    const oldToken = lastToken(mailer)
    await request(app).put('/api/me/email').set(bearer(body.token)).send({ email: 'new@example.com' })
    expect((await request(app).post('/api/auth/verify-email').send({ token: oldToken })).status).toBe(400)
    expect((await request(app).post('/api/auth/verify-email').send({ token: lastToken(mailer) })).status).toBe(200)
  })

  it('validates the body', async () => {
    const { app } = makeTestApp()
    expect((await request(app).post('/api/auth/verify-email').send({})).status).toBe(400)
  })
})

describe('adding, changing and removing an email on an account', () => {
  it('add sends a link, change resets verification, remove clears it', async () => {
    const { app, mailer } = makeTestApp()
    const { body } = await register(app, base)
    const h = bearer(body.token)
    const added = await request(app).put('/api/me/email').set(h).send({ email: 'a@example.com' })
    expect(added.status).toBe(200)
    expect(added.body).toMatchObject({ mailSent: true, user: { email: 'a@example.com', emailVerified: false } })
    await request(app).post('/api/auth/verify-email').send({ token: lastToken(mailer) })
    expect((await request(app).get('/api/auth/me').set(h)).body.user.emailVerified).toBe(true)
    // Saving the same, already confirmed address does not send another mail.
    const sentBefore = mailer.sent.length
    await request(app).put('/api/me/email').set(h).send({ email: 'A@example.com' })
    expect(mailer.sent).toHaveLength(sentBefore)
    expect((await request(app).get('/api/auth/me').set(h)).body.user.emailVerified).toBe(true)
    // A different address is unverified again.
    const changed = await request(app).put('/api/me/email').set(h).send({ email: 'b@example.com' })
    expect(changed.body.user.emailVerified).toBe(false)
    expect((await request(app).delete('/api/me/email').set(h)).status).toBe(204)
    expect((await request(app).get('/api/auth/me').set(h)).body.user.email).toBeNull()
  })

  it('refuses an email used by someone else and needs a session', async () => {
    const { app } = makeTestApp()
    await register(app)
    const second = (await register(app, { username: 'second', password: 'second password' })).body
    const res = await request(app).put('/api/me/email').set(bearer(second.token)).send({ email: 'bhavya@example.com' })
    expect(res.status).toBe(409)
    expect((await request(app).put('/api/me/email').send({ email: 'x@example.com' })).status).toBe(401)
    expect((await request(app).put('/api/me/email').set(bearer(second.token)).send({ email: 'bad' })).status).toBe(400)
  })

  it('resend works only for an unverified address', async () => {
    const { app, mailer } = makeTestApp()
    const none = (await register(app, base)).body
    expect((await request(app).post('/api/me/email/resend').set(bearer(none.token))).body.error.code).toBe('no_email')
    const { body } = await register(app, { username: 'withmail', password: 'second password', email: 'w@example.com' })
    const first = lastToken(mailer)
    const res = await request(app).post('/api/me/email/resend').set(bearer(body.token))
    expect(res.body.mailSent).toBe(true)
    expect(lastToken(mailer)).not.toBe(first)
    // Only the newest link works.
    expect((await request(app).post('/api/auth/verify-email').send({ token: first })).status).toBe(400)
    await request(app).post('/api/auth/verify-email').send({ token: lastToken(mailer) })
    const done = await request(app).post('/api/me/email/resend').set(bearer(body.token))
    expect(done.status).toBe(409)
  })
})

describe('login with email', () => {
  it('accepts the email address in place of the username', async () => {
    const { app } = makeTestApp()
    await register(app)
    const ok = await request(app).post('/api/auth/login').send({ username: 'bhavya@example.com', password: base.password })
    expect(ok.status).toBe(200)
    expect(ok.body.user.username).toBe('Bhavya')
    const bad = await request(app).post('/api/auth/login').send({ username: 'bhavya@example.com', password: 'wrong password!' })
    expect(bad.status).toBe(401)
    expect((await request(app).post('/api/auth/login').send({ username: 'nobody@example.com', password: 'whatever pw' })).status).toBe(401)
  })
})

describe('forgotten password', () => {
  const verified = async (app: App, mailer: MemoryMailer) => {
    const { body } = await register(app)
    await request(app).post('/api/auth/verify-email').send({ token: lastToken(mailer) })
    mailer.sent.length = 0
    return body
  }

  it('mails a reset link only for a confirmed address, with the same answer for everyone', async () => {
    const { app, mailer } = makeTestApp()
    await register(app) // not confirmed
    const unconfirmed = await request(app).post('/api/auth/forgot-password').send({ email: 'bhavya@example.com' })
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' })
    expect(unconfirmed.body).toEqual({ ok: true })
    expect(unknown.body).toEqual(unconfirmed.body)
    expect(mailer.sent.filter((m) => /Reset/.test(m.subject))).toHaveLength(0)
    expect((await request(app).post('/api/auth/forgot-password').send({ email: 'bad' })).status).toBe(400)
  })

  it('a reset link sets a new password, signs out other sessions, and works once', async () => {
    const { app, mailer } = makeTestApp()
    const user = await verified(app, mailer)
    await request(app).post('/api/auth/forgot-password').send({ email: 'bhavya@example.com' })
    expect(mailer.sent).toHaveLength(1)
    expect(mailer.sent[0].text).toMatch(/\/reset-password\?token=/)
    const token = lastToken(mailer)
    const done = await request(app).post('/api/auth/reset-password').send({ token, password: 'brand new password' })
    expect(done.status).toBe(200)
    expect((await request(app).get('/api/auth/me').set(bearer(user.token))).status).toBe(401)
    expect((await request(app).post('/api/auth/login').send({ username: 'Bhavya', password: base.password })).status).toBe(401)
    expect((await request(app).post('/api/auth/login').send({ username: 'Bhavya', password: 'brand new password' })).status).toBe(200)
    const again = await request(app).post('/api/auth/reset-password').send({ token, password: 'another new password' })
    expect(again.status).toBe(400)
  })

  it('rejects a weak new password, a bad token, and a verify token used as a reset token', async () => {
    const { app, mailer } = makeTestApp()
    await verified(app, mailer)
    await request(app).post('/api/auth/forgot-password').send({ email: 'bhavya@example.com' })
    const token = lastToken(mailer)
    expect((await request(app).post('/api/auth/reset-password').send({ token, password: 'short' })).status).toBe(400)
    expect((await request(app).post('/api/auth/reset-password').send({ token: 'z'.repeat(30), password: 'long enough pw' })).status).toBe(400)
    const { body } = await register(app, { username: 'other', password: 'other password', email: 'o@example.com' })
    expect(body.user.username).toBe('other')
    const verifyToken = lastToken(mailer)
    expect((await request(app).post('/api/auth/reset-password').send({ token: verifyToken, password: 'long enough pw' })).status).toBe(400)
  })

  it('a reset link expires', async () => {
    const { app, mailer, db } = makeTestApp()
    await verified(app, mailer)
    await request(app).post('/api/auth/forgot-password').send({ email: 'bhavya@example.com' })
    db.prepare("UPDATE email_tokens SET expires_at = '2000-01-01T00:00:00.000Z'").run()
    expect((await request(app).post('/api/auth/reset-password').send({ token: lastToken(mailer), password: 'long enough pw' })).status).toBe(400)
  })

  it('a reset link does not work after the email was removed or changed', async () => {
    const { app, mailer } = makeTestApp()
    const user = await verified(app, mailer)
    await request(app).post('/api/auth/forgot-password').send({ email: 'bhavya@example.com' })
    const token = lastToken(mailer)
    await request(app).put('/api/me/email').set(bearer(user.token)).send({ email: 'changed@example.com' })
    expect((await request(app).post('/api/auth/reset-password').send({ token, password: 'long enough pw' })).status).toBe(400)
  })
})

describe('existing databases', () => {
  it('adds the email columns to a database made before emails existed', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { DatabaseSync } = await import('node:sqlite')
    const dir = mkdtempSync(join(tmpdir(), 'chroma-mig-'))
    const file = join(dir, 'old.db')
    try {
      const old = new DatabaseSync(file)
      old.exec("CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, profile_type TEXT, profile_severity REAL, profile_method TEXT, profile_updated_at TEXT, created_at TEXT NOT NULL)")
      old.exec("INSERT INTO users (id, username, password_hash, created_at) VALUES ('1', 'olduser', 'x', '2026-01-01')")
      old.close()
      const db = openDb(file)
      const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name)
      expect(cols).toEqual(expect.arrayContaining(['email', 'email_verified_at']))
      expect(db.prepare('SELECT username FROM users').get()).toEqual({ username: 'olduser' })
      openDb(file).close() // a second open must not fail
      db.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('mailers', () => {
  it('ConsoleMailer prints the message', async () => {
    const lines: string[] = []
    await new ConsoleMailer({ log: (m: string) => lines.push(m) }).send({ to: 'a@b.co', subject: 'Hi', text: 'link' })
    expect(lines[0]).toContain('a@b.co')
    expect(lines[0]).toContain('link')
  })

  it('createMailer picks Resend only when a key is set', () => {
    expect(createMailer({ resendApiKey: null, mailFrom: 'x' }, { log: () => undefined })).toBeInstanceOf(ConsoleMailer)
    expect(createMailer({ resendApiKey: 'key', mailFrom: 'x' })).toBeInstanceOf(ResendMailer)
  })

  it('ResendMailer posts to the Resend API with the key and fails on an error answer', async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const ok = new ResendMailer('re_key', 'Me <me@x.co>', async (url, init) => {
      calls.push({ url, init })
      return new Response('{}', { status: 200 })
    })
    await ok.send({ to: 'a@b.co', subject: 'S', text: 'T' })
    expect(calls[0].url).toBe('https://api.resend.com/emails')
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer re_key')
    expect(JSON.parse(calls[0].init?.body as string)).toEqual({ from: 'Me <me@x.co>', to: ['a@b.co'], subject: 'S', text: 'T' })
    const bad = new ResendMailer('k', 'f', async () => new Response('no', { status: 422 }))
    await expect(bad.send({ to: 'a@b.co', subject: 'S', text: 'T' })).rejects.toThrow('422')
  })
})
