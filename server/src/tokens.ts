import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

export const newId = (): string => randomUUID()

/** 256 bits of randomness, URL-safe. This is the only credential for editing a profile. */
export const newToken = (): string => randomBytes(32).toString('base64url')

/** Only this hash is stored. The token has high entropy, so a plain SHA-256 is appropriate (unlike passwords). */
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

export function tokenMatches(token: string, storedHash: string): boolean {
  const a = Buffer.from(hashToken(token), 'hex')
  const b = Buffer.from(storedHash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}
