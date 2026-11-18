import cors from 'cors'
import express, { type ErrorRequestHandler, type Express } from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import type { Config } from './config.js'
import type { Db } from './db.js'
import { HttpError, errorBody } from './errors.js'
import { AccountStore } from './accountStore.js'
import { createMailer, type Mailer } from './mailer.js'
import { createAccountRouter } from './routes/account.js'
import { createProfilesRouter } from './routes/profiles.js'
import { ProfileStore } from './store.js'

export interface AppDeps {
  db: Db
  config: Config
  logger?: Pick<Console, 'error'>
  /** Defaults to Resend when RESEND_API_KEY is set, else prints emails to the log. */
  mailer?: Mailer
}

interface BodyParserError {
  type?: string
  status?: number
}

const errorHandler = (logger: Pick<Console, 'error'>): ErrorRequestHandler => (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json(errorBody(err.code, err.message, err.details))
    return
  }
  const bp = err as BodyParserError
  if (bp?.type === 'entity.parse.failed') {
    res.status(400).json(errorBody('invalid_json', 'The request body is not valid JSON.'))
    return
  }
  if (bp?.type === 'entity.too.large') {
    res.status(413).json(errorBody('payload_too_large', 'The request body is too large.'))
    return
  }
  // Anything else is a bug or an outage: log it here, tell the client nothing about internals.
  logger.error(err)
  res.status(500).json(errorBody('internal_error', 'Something went wrong.'))
}

/**
 * True when the browser origin is on the allow list. An entry may end in ":*" to allow any port,
 * for example "http://localhost:*", because the dev server moves to another port when 5173 is taken.
 */
export function originAllowed(origin: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) => {
    if (entry === origin) return true
    if (!entry.endsWith(':*')) return false
    const prefix = entry.slice(0, -1) // keeps the colon
    return origin.startsWith(prefix) && /^\d{1,5}$/.test(origin.slice(prefix.length))
  })
}

export function createApp({ db, config, logger = console, mailer = createMailer(config) }: AppDeps): Express {
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy)

  app.use(helmet())
  app.use(
    cors({
      // Requests without an Origin header (curl, server to server) are allowed; browsers must be on the list.
      origin: (origin, callback) => callback(null, !origin || originAllowed(origin, config.corsOrigins)),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'x-edit-token', 'Authorization'],
      maxAge: 600,
    }),
  )
  app.use(
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.rateLimitMax,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json(errorBody('rate_limited', 'Too many requests. Try again later.'))
      },
    }),
  )
  app.use(express.json({ limit: '10kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })
  app.use('/api/profiles', createProfilesRouter(new ProfileStore(db)))
  app.use('/api', createAccountRouter(new AccountStore(db), config, mailer, logger))

  app.use((_req, res) => {
    res.status(404).json(errorBody('not_found', 'Route not found.'))
  })
  app.use(errorHandler(logger))
  return app
}
