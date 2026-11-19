import { z } from 'zod'

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_PATH: z.string().min(1).default('./data/chromaassist.db'),
  CORS_ORIGINS: z.string().default('http://localhost:*,http://127.0.0.1:*'),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
  SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  APP_URL: z.string().url().default('http://localhost:5173'),
  MAIL_FROM: z.string().min(3).default('ChromaAssist <onboarding@resend.dev>'),
  RESEND_API_KEY: z.string().min(1).optional(),
  ADMIN_USERNAMES: z.string().default(''),
})

export interface Config {
  port: number
  databasePath: string
  corsOrigins: string[]
  rateLimitMax: number
  rateLimitWindowMs: number
  trustProxy: number
  authRateLimitMax: number
  sessionDays: number
  /** Public address of the web app, used in the links inside emails. */
  appUrl: string
  mailFrom: string
  /** null means emails are printed to the server log instead of sent. */
  resendApiKey: string | null
  /** Lower-case usernames that get the admin role (read-only access to everyone's test records). */
  adminUsernames: string[]
}

/** Reads and validates environment variables. Throws a readable error for bad values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment: ${problems}`)
  }
  const e = parsed.data
  return {
    port: e.PORT,
    databasePath: e.DATABASE_PATH,
    corsOrigins: e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
    rateLimitMax: e.RATE_LIMIT_MAX,
    rateLimitWindowMs: e.RATE_LIMIT_WINDOW_MS,
    trustProxy: e.TRUST_PROXY,
    authRateLimitMax: e.AUTH_RATE_LIMIT_MAX,
    sessionDays: e.SESSION_DAYS,
    appUrl: e.APP_URL.replace(/\/+$/, ''),
    mailFrom: e.MAIL_FROM,
    resendApiKey: e.RESEND_API_KEY ?? null,
    adminUsernames: e.ADMIN_USERNAMES.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean),
  }
}
