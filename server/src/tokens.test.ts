import { hashToken, newToken, tokenMatches } from './tokens.js'

describe('tokens', () => {
  it('generates unique high-entropy tokens', () => {
    const set = new Set(Array.from({ length: 50 }, newToken))
    expect(set.size).toBe(50)
    expect(newToken().length).toBeGreaterThanOrEqual(43)
  })
  it('matches only the right token', () => {
    const t = newToken()
    const h = hashToken(t)
    expect(tokenMatches(t, h)).toBe(true)
    expect(tokenMatches(newToken(), h)).toBe(false)
    expect(tokenMatches('', h)).toBe(false)
    expect(tokenMatches(t, 'not-hex')).toBe(false)
  })
})
