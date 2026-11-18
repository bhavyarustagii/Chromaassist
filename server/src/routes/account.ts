import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import type { Config } from '../config.js'
import { AccountStore, type UserRow } from '../accountStore.js'
import { HttpError, errorBody } from '../errors.js'
import { DUMMY_HASH_PROMISE, hashPassword, verifyPassword } from '../passwords.js'
import { credentialsSchema, idSchema, profileBodySchema, recordBodySchema } from '../schemas.js'
import { hashToken, newId, newToken } from '../tokens.js'
import { parse } from './parse.js'

const DAY_MS = 86_400_000

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserRow
    sessionTokenHash?: string
  }
}

const publicUser = (u: UserRow) => ({ id: u.id, username: u.username, createdAt: u.createdAt })

/** Accounts, login sessions, the account profile and calibration records. */
export function createAccountRouter(store: AccountStore, config: Config): Router {
  const router = Router()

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

  const startSession = (user: UserRow) => {
    const token = newToken()
    const now = new Date()
    store.createSession(hashToken(token), user.id, now.toISOString(), new Date(now.getTime() + config.sessionDays * DAY_MS).toISOString())
    return { token, user: publicUser(user) }
  }

  router.post('/auth/register', authLimiter, async (req, res) => {
    const { username, password } = parse(credentialsSchema, req.body, 'sign-up details')
    if (store.findUserByName(username)) throw new HttpError(409, 'username_taken', 'That username is already taken.')
    const id = newId()
    const now = new Date().toISOString()
    try {
      store.createUser(id, username, await hashPassword(password), now)
    } catch (err) {
      // Two sign-ups with the same name at once: the UNIQUE constraint decides.
      if (err instanceof Error && /UNIQUE/i.test(err.message)) throw new HttpError(409, 'username_taken', 'That username is already taken.')
      throw err
    }
    res.status(201).json(startSession(store.findUserById(id) as UserRow))
  })

  router.post('/auth/login', authLimiter, async (req, res) => {
    const { username, password } = parse(credentialsSchema, req.body, 'sign-in details')
    const user = store.findUserByName(username)
    // Same work whether or not the user exists, and one message for both failures.
    const ok = await verifyPassword(password, user ? user.passwordHash : await DUMMY_HASH_PROMISE)
    if (!user || !ok) throw new HttpError(401, 'invalid_credentials', 'Wrong username or password.')
    res.json(startSession(user))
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

  return router
}
