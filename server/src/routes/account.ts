import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import type { Config } from '../config.js'
import { AccountStore, type UserRow } from '../accountStore.js'
import { HttpError, errorBody } from '../errors.js'
import { DUMMY_HASH_PROMISE, hashPassword, verifyPassword } from '../passwords.js'
import { resetPasswordMail, verifyEmailMail, type Mailer } from '../mailer.js'
import { emailBodySchema, forgotSchema, idSchema, loginSchema, profileBodySchema, recordBodySchema, registerSchema, resetSchema, tokenBodySchema } from '../schemas.js'
import { hashToken, newId, newToken } from '../tokens.js'
import { parse } from './parse.js'

const DAY_MS = 86_400_000
const VERIFY_HOURS = 24
const RESET_HOURS = 1

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserRow
    sessionTokenHash?: string
  }
}


/** Accounts, login sessions, the account profile and calibration records. */
export function createAccountRouter(store: AccountStore, config: Config, mailer: Mailer, logger: Pick<Console, 'error'> = console): Router {
  const router = Router()

  const isAdmin = (u: UserRow): boolean => config.adminUsernames.includes(u.username.toLowerCase())
  const publicUser = (u: UserRow) => ({ id: u.id, username: u.username, createdAt: u.createdAt, email: u.email, emailVerified: u.emailVerified, isAdmin: isAdmin(u) })

  const authLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.authRateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      res.status(429).json(errorBody('rate_limited', 'Too many sign-in attempts. Try again later.'))
    },
  })

  /** Needs "Authorization: Bearer <token>" from a live session. */
  const requireUser: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    const header = req.header('authorization') ?? ''
    const match = /^Bearer (.+)$/.exec(header)
    if (!match) throw new HttpError(401, 'auth_required', 'Sign in to use this.')
    const tokenHash = hashToken(match[1])
    const user = store.userForSession(tokenHash, new Date().toISOString())
    if (!user) throw new HttpError(401, 'auth_required', 'Your session has ended. Sign in again.')
    req.user = user
    req.sessionTokenHash = tokenHash
    next()
  }

  /** Runs after requireUser. The role comes from the server's ADMIN_USERNAMES list, never from the client. */
  const requireAdmin: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !isAdmin(req.user)) throw new HttpError(403, 'admin_only', 'This page is for administrators.')
    next()
  }

  const startSession = (user: UserRow) => {
    const token = newToken()
    const now = new Date()
    store.createSession(hashToken(token), user.id, now.toISOString(), new Date(now.getTime() + config.sessionDays * DAY_MS).toISOString())
    return { token, user: publicUser(user) }
  }

  /** Creates a one-time link token and mails it. A mail failure is logged, never shown as a server error. */
  const sendLink = async (user: { id: string; username: string }, email: string, kind: 'verify' | 'reset'): Promise<boolean> => {
    const token = newToken()
    const now = new Date()
    const hours = kind === 'verify' ? VERIFY_HOURS : RESET_HOURS
    store.createEmailToken(hashToken(token), user.id, kind, email, now.toISOString(), new Date(now.getTime() + hours * 3_600_000).toISOString())
    const link = `${config.appUrl}/${kind === 'verify' ? 'verify-email' : 'reset-password'}?token=${encodeURIComponent(token)}`
    try {
      await mailer.send(kind === 'verify' ? verifyEmailMail(email, link) : resetPasswordMail(email, user.username, link))
      return true
    } catch (err) {
      logger.error(err)
      return false
    }
  }

  router.post('/auth/register', authLimiter, async (req, res) => {
    const { username, password, email } = parse(registerSchema, req.body, 'sign-up details')
    if (store.findUserByName(username)) throw new HttpError(409, 'username_taken', 'That username is already taken.')
    if (email && store.findUserByEmail(email)) throw new HttpError(409, 'email_taken', 'That email is already used by another account.')
    const id = newId()
    const now = new Date().toISOString()
    try {
      store.createUser(id, username, await hashPassword(password), now, email ?? null)
    } catch (err) {
      // Two sign-ups with the same name or email at once: the UNIQUE constraint decides.
      if (err instanceof Error && /UNIQUE/i.test(err.message)) {
        throw new HttpError(409, /email/i.test(err.message) ? 'email_taken' : 'username_taken', /email/i.test(err.message) ? 'That email is already used by another account.' : 'That username is already taken.')
      }
      throw err
    }
    if (email) await sendLink({ id, username }, email, 'verify')
    res.status(201).json(startSession(store.findUserById(id) as UserRow))
  })

  router.post('/auth/login', authLimiter, async (req, res) => {
    const { username: who, password } = parse(loginSchema, req.body, 'sign-in details')
    const user = who.includes('@') ? store.findUserByEmail(who) : store.findUserByName(who)
    // Same work whether or not the user exists, and one message for both failures.
    const ok = await verifyPassword(password, user ? user.passwordHash : await DUMMY_HASH_PROMISE)
    if (!user || !ok) throw new HttpError(401, 'invalid_credentials', 'Wrong username or password.')
    res.json(startSession(user))
  })

  router.post('/auth/verify-email', authLimiter, (req, res) => {
    const { token } = parse(tokenBodySchema, req.body, 'token')
    const now = new Date().toISOString()
    const used = store.consumeEmailToken(hashToken(token), 'verify', now)
    const user = used && store.findUserById(used.userId)
    // The address must still be the one the link was sent to (it may have been changed since).
    if (!used || !user || user.email?.toLowerCase() !== used.email.toLowerCase()) {
      throw new HttpError(400, 'invalid_token', 'This link is not valid any more. Ask for a new one from your account page.')
    }
    store.markEmailVerified(user.id, now)
    res.json({ email: user.email })
  })

  router.post('/auth/forgot-password', authLimiter, async (req, res) => {
    const { email } = parse(forgotSchema, req.body, 'email')
    const user = store.findUserByEmail(email)
    // Only a confirmed address gets a link, and the answer is the same either way so nobody can probe for accounts.
    if (user?.email && user.emailVerified) await sendLink(user, user.email, 'reset')
    res.json({ ok: true })
  })

  router.post('/auth/reset-password', authLimiter, async (req, res) => {
    const { token, password } = parse(resetSchema, req.body, 'reset details')
    const used = store.consumeEmailToken(hashToken(token), 'reset', new Date().toISOString())
    const user = used && store.findUserById(used.userId)
    if (!used || !user || user.email?.toLowerCase() !== used.email.toLowerCase()) {
      throw new HttpError(400, 'invalid_token', 'This link is not valid any more. Ask for a new one.')
    }
    store.setPassword(user.id, await hashPassword(password))
    store.deleteSessionsForUser(user.id) // anyone signed in with the old password is signed out
    res.json({ ok: true })
  })

  router.put('/me/email', requireUser, async (req, res) => {
    const { email } = parse(emailBodySchema, req.body, 'email')
    const user = req.user as UserRow
    const other = store.findUserByEmail(email)
    if (other && other.id !== user.id) throw new HttpError(409, 'email_taken', 'That email is already used by another account.')
    if (user.email?.toLowerCase() !== email.toLowerCase()) store.setEmail(user.id, email)
    const sent = !user.emailVerified || user.email?.toLowerCase() !== email.toLowerCase() ? await sendLink(user, email, 'verify') : true
    res.json({ user: publicUser(store.findUserById(user.id) as UserRow), mailSent: sent })
  })

  router.delete('/me/email', requireUser, (req, res) => {
    store.setEmail((req.user as UserRow).id, null)
    res.status(204).end()
  })

  router.post('/me/email/resend', requireUser, authLimiter, async (req, res) => {
    const user = req.user as UserRow
    if (!user.email) throw new HttpError(400, 'no_email', 'Add an email address first.')
    if (user.emailVerified) throw new HttpError(409, 'already_verified', 'This email is already confirmed.')
    res.json({ mailSent: await sendLink(user, user.email, 'verify') })
  })

  router.post('/auth/logout', requireUser, (req, res) => {
    store.deleteSession(req.sessionTokenHash as string)
    res.status(204).end()
  })

  router.get('/auth/me', requireUser, (req, res) => {
    res.json({ user: publicUser(req.user as UserRow) })
  })

  router.delete('/auth/me', requireUser, (req, res) => {
    store.deleteUser((req.user as UserRow).id)
    res.status(204).end()
  })

  router.get('/me/profile', requireUser, (req, res) => {
    const profile = store.getProfile((req.user as UserRow).id)
    if (!profile) throw new HttpError(404, 'not_found', 'No profile saved on this account yet.')
    res.json(profile)
  })

  router.put('/me/profile', requireUser, (req, res) => {
    const body = parse(profileBodySchema, req.body, 'profile')
    const userId = (req.user as UserRow).id
    store.setProfile(userId, body, new Date().toISOString())
    res.json(store.getProfile(userId))
  })

  router.delete('/me/profile', requireUser, (req, res) => {
    store.clearProfile((req.user as UserRow).id)
    res.status(204).end()
  })

  router.get('/records', requireUser, (req, res) => {
    res.json({ records: store.listRecords((req.user as UserRow).id) })
  })

  router.post('/records', requireUser, (req, res) => {
    const body = parse(recordBodySchema, req.body, 'record')
    const userId = (req.user as UserRow).id
    const id = newId()
    store.addRecord(id, userId, body, new Date().toISOString())
    res.status(201).json(store.getRecord(userId, id))
  })

  router.delete('/records/:id', requireUser, (req, res) => {
    const id = parse(idSchema, req.params.id, 'record id')
    if (!store.deleteRecord((req.user as UserRow).id, id)) throw new HttpError(404, 'not_found', 'Record not found.')
    res.status(204).end()
  })

  router.delete('/records', requireUser, (req, res) => {
    store.clearRecords((req.user as UserRow).id)
    res.status(204).end()
  })

  // Read-only on purpose: an admin can look at and export the data but cannot change or delete it.
  router.get('/admin/users', requireUser, requireAdmin, (_req, res) => {
    res.json({ users: store.listUsersForAdmin() })
  })

  router.get('/admin/records', requireUser, requireAdmin, (req, res) => {
    const raw = req.query.userId
    const userId = raw === undefined ? undefined : parse(idSchema, raw, 'user id')
    res.json({ records: store.listRecordsForAdmin(userId) })
  })

  return router
}
