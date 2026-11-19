import { originAllowed } from './app.js'
import { loadConfig } from './config.js'

describe('admin usernames', () => {
  it('reads a comma-separated list, lower-cased', () => {
    expect(loadConfig({ ADMIN_USERNAMES: ' Bhavya, Khushi ,' }).adminUsernames).toEqual(['bhavya', 'khushi'])
    expect(loadConfig({}).adminUsernames).toEqual([])
  })
})

describe('originAllowed', () => {
  it('matches exact origins and any port for a ":*" entry, nothing else', () => {
    const list = ['https://app.example', 'http://localhost:*']
    expect(originAllowed('https://app.example', list)).toBe(true)
    expect(originAllowed('http://localhost:5177', list)).toBe(true)
    expect(originAllowed('http://localhost', list)).toBe(false)
    expect(originAllowed('http://localhost:5177.evil.com', list)).toBe(false)
    expect(originAllowed('http://localhost:abc', list)).toBe(false)
    expect(originAllowed('https://evil.example', list)).toBe(false)
    expect(originAllowed('https://app.example:8080', list)).toBe(false)
  })
})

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
