import type { Config } from './config.js'
import { createApp } from './app.js'
import { openDb } from './db.js'

export const testConfig = (overrides: Partial<Config> = {}): Config => ({
  port: 0,
  databasePath: ':memory:',
  corsOrigins: ['http://localhost:5173'],
  rateLimitMax: 1000,
  rateLimitWindowMs: 60_000,
  trustProxy: 0,
  authRateLimitMax: 1000,
  sessionDays: 30,
  ...overrides,
})

export function makeTestApp(overrides: Partial<Config> = {}) {
  const db = openDb(':memory:')
  const errors: unknown[] = []
  const app = createApp({ db, config: testConfig(overrides), logger: { error: (e: unknown) => errors.push(e) } })
  return { app, db, errors }
}
