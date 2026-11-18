import { loadConfig } from './config.js'

describe('loadConfig', () => {
  it('uses defaults and parses the origin list', () => {
    const c = loadConfig({ CORS_ORIGINS: 'https://a.example, https://b.example' })
    expect(c.port).toBe(3001)
    expect(c.corsOrigins).toEqual(['https://a.example', 'https://b.example'])
    expect(c.rateLimitMax).toBe(100)
  })
  it('reads mail settings and trims a trailing slash from APP_URL', () => {
    const c = loadConfig({ APP_URL: 'https://chroma.example/', RESEND_API_KEY: 're_x', MAIL_FROM: 'A <a@b.co>' })
    expect(c).toMatchObject({ appUrl: 'https://chroma.example', resendApiKey: 're_x', mailFrom: 'A <a@b.co>' })
    expect(loadConfig({}).resendApiKey).toBeNull()
    expect(() => loadConfig({ APP_URL: 'nope' })).toThrow(/APP_URL/)
  })
  it('accepts :memory: as the database path', () => {
    expect(loadConfig({ DATABASE_PATH: ':memory:' }).databasePath).toBe(':memory:')
  })
  it('throws a readable error for bad values', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/Invalid environment: PORT/)
    expect(() => loadConfig({ RATE_LIMIT_MAX: '0' })).toThrow(/RATE_LIMIT_MAX/)
  })
})
