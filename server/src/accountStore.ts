import type { Db } from './db.js'
import type { ProfileBody, RecordBody } from './schemas.js'

export interface UserRow {
  id: string
  username: string
  passwordHash: string
  createdAt: string
  email: string | null
  emailVerified: boolean
}

export type EmailTokenKind = 'verify' | 'reset'

export interface AccountProfile {
  type: ProfileBody['type']
  severity: number
  method: ProfileBody['method']
  updatedAt: string
}

export interface RecordRow {
  id: string
  takenAt: string
  status: RecordBody['status']
  type: RecordBody['type']
  severity: number | null
  thresholds: { L: number; M: number; S: number }
  severities: { L: number; M: number; S: number }
  trials: number
  durationSec: number | null
}

interface RawUser {
  id: string
  username: string
  password_hash: string
  created_at: string
  email: string | null
  email_verified_at: string | null
}
interface RawProfile {
  profile_type: ProfileBody['type'] | null
  profile_severity: number | null
  profile_method: ProfileBody['method'] | null
  profile_updated_at: string | null
}
interface RawRecord {
  id: string
  taken_at: string
  status: RecordBody['status']
  type: RecordBody['type']
  severity: number | null
  thr_l: number
  thr_m: number
  thr_s: number
  sev_l: number
  sev_m: number
  sev_s: number
  trials: number
  duration_s: number | null
}

const USER_COLUMNS = 'id, username, password_hash, created_at, email, email_verified_at'

const toUser = (r: RawUser): UserRow => ({
  id: r.id,
  username: r.username,
  passwordHash: r.password_hash,
  createdAt: r.created_at,
  email: r.email,
  emailVerified: r.email !== null && r.email_verified_at !== null,
})

const toRecord = (r: RawRecord): RecordRow => ({
  id: r.id,
  takenAt: r.taken_at,
  status: r.status,
  type: r.type,
  severity: r.severity,
  thresholds: { L: r.thr_l, M: r.thr_m, S: r.thr_s },
  severities: { L: r.sev_l, M: r.sev_m, S: r.sev_s },
  trials: r.trials,
  durationSec: r.duration_s,
})

export interface AdminUserRow {
  id: string
  username: string
  createdAt: string
  profile: { type: ProfileBody['type']; severity: number; method: ProfileBody['method'] } | null
  recordCount: number
  lastTestAt: string | null
}

export interface AdminRecordRow extends RecordRow {
  userId: string
  username: string
}

/** Users, login sessions, the account profile and calibration records. All SQL uses bound parameters. */
export class AccountStore {
  private readonly db: Db

  constructor(db: Db) {
    this.db = db
  }

  createUser(id: string, username: string, passwordHash: string, now: string, email: string | null = null): void {
    this.db.prepare('INSERT INTO users (id, username, password_hash, created_at, email) VALUES (?, ?, ?, ?, ?)').run(id, username, passwordHash, now, email)
  }

  findUserByName(username: string): UserRow | undefined {
    const r = this.db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE username = ?`).get(username) as RawUser | undefined
    return r && toUser(r)
  }

  findUserById(id: string): UserRow | undefined {
    const r = this.db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).get(id) as RawUser | undefined
    return r && toUser(r)
  }

  findUserByEmail(email: string): UserRow | undefined {
    const r = this.db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ? COLLATE NOCASE`).get(email) as RawUser | undefined
    return r && toUser(r)
  }

  /** Sets (or clears) the email. A changed address is unverified until its link is used. */
  setEmail(userId: string, email: string | null): void {
    this.db.prepare('UPDATE users SET email = ?, email_verified_at = NULL WHERE id = ?').run(email, userId)
  }

  markEmailVerified(userId: string, now: string): void {
    this.db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').run(now, userId)
  }

  setPassword(userId: string, passwordHash: string): void {
    this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId)
  }

  deleteSessionsForUser(userId: string): void {
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
  }

  /** Replaces any earlier unused token of this kind, so only the newest link works. */
  createEmailToken(tokenHash: string, userId: string, kind: EmailTokenKind, email: string, now: string, expiresAt: string): void {
    this.db.prepare('DELETE FROM email_tokens WHERE user_id = ? AND kind = ?').run(userId, kind)
    this.db
      .prepare('INSERT INTO email_tokens (token_hash, user_id, kind, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(tokenHash, userId, kind, email, now, expiresAt)
  }

  /** Uses a token once. Returns who and which address it was for, or undefined when unknown, used or expired. */
  consumeEmailToken(tokenHash: string, kind: EmailTokenKind, now: string): { userId: string; email: string } | undefined {
    const r = this.db
      .prepare('UPDATE email_tokens SET used_at = ? WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ? RETURNING user_id, email')
      .get(now, tokenHash, kind, now) as { user_id: string; email: string } | undefined
    return r && { userId: r.user_id, email: r.email }
  }

  deleteUser(id: string): void {
    this.db.prepare('DELETE FROM users WHERE id = ?').run(id)
  }

  createSession(tokenHash: string, userId: string, now: string, expiresAt: string): void {
    this.db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(tokenHash, userId, now, expiresAt)
  }

  /** The user for a live session token hash, or undefined when unknown or expired. Expired rows are removed. */
  userForSession(tokenHash: string, now: string): UserRow | undefined {
    const row = this.db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(tokenHash) as { user_id: string; expires_at: string } | undefined
    if (!row) return undefined
    if (row.expires_at <= now) {
      this.deleteSession(tokenHash)
      return undefined
    }
    return this.findUserById(row.user_id)
  }

  deleteSession(tokenHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash)
  }

  getProfile(userId: string): AccountProfile | null {
    const r = this.db
      .prepare('SELECT profile_type, profile_severity, profile_method, profile_updated_at FROM users WHERE id = ?')
      .get(userId) as RawProfile | undefined
    if (!r || r.profile_type === null || r.profile_severity === null || r.profile_method === null || r.profile_updated_at === null) return null
    return { type: r.profile_type, severity: r.profile_severity, method: r.profile_method, updatedAt: r.profile_updated_at }
  }

  setProfile(userId: string, body: ProfileBody, now: string): void {
    this.db
      .prepare('UPDATE users SET profile_type = ?, profile_severity = ?, profile_method = ?, profile_updated_at = ? WHERE id = ?')
      .run(body.type, body.severity, body.method, now, userId)
  }

  clearProfile(userId: string): void {
    this.db
      .prepare('UPDATE users SET profile_type = NULL, profile_severity = NULL, profile_method = NULL, profile_updated_at = NULL WHERE id = ?')
      .run(userId)
  }

  addRecord(id: string, userId: string, body: RecordBody, now: string): void {
    this.db
      .prepare(
        `INSERT INTO calibration_records
         (id, user_id, taken_at, status, type, severity, thr_l, thr_m, thr_s, sev_l, sev_m, sev_s, trials, duration_s)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id, userId, body.takenAt ?? now, body.status, body.type, body.severity,
        body.thresholds.L, body.thresholds.M, body.thresholds.S,
        body.severities.L, body.severities.M, body.severities.S,
        body.trials, body.durationSec ?? null,
      )
  }

  /** Newest first. */
  listRecords(userId: string, limit = 500): RecordRow[] {
    const rows = this.db
      .prepare('SELECT * FROM calibration_records WHERE user_id = ? ORDER BY taken_at DESC, rowid DESC LIMIT ?')
      .all(userId, limit) as unknown as RawRecord[]
    return rows.map(toRecord)
  }

  getRecord(userId: string, id: string): RecordRow | undefined {
    const r = this.db.prepare('SELECT * FROM calibration_records WHERE user_id = ? AND id = ?').get(userId, id) as RawRecord | undefined
    return r && toRecord(r)
  }

  deleteRecord(userId: string, id: string): boolean {
    return Number(this.db.prepare('DELETE FROM calibration_records WHERE user_id = ? AND id = ?').run(userId, id).changes) > 0
  }

  clearRecords(userId: string): void {
    this.db.prepare('DELETE FROM calibration_records WHERE user_id = ?').run(userId)
  }

  /** Every account with its profile and test count. No emails or password data. */
  listUsersForAdmin(): AdminUserRow[] {
    const rows = this.db
      .prepare(
        `SELECT u.id, u.username, u.created_at, u.profile_type, u.profile_severity, u.profile_method,
                COUNT(r.id) AS n, MAX(r.taken_at) AS last_at
           FROM users u LEFT JOIN calibration_records r ON r.user_id = u.id
          GROUP BY u.id ORDER BY u.username COLLATE NOCASE`,
      )
      .all() as unknown as (Pick<RawUser, 'id' | 'username' | 'created_at'> & RawProfile & { n: number; last_at: string | null })[]
    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      createdAt: r.created_at,
      profile:
        r.profile_type && r.profile_severity !== null && r.profile_method
          ? { type: r.profile_type, severity: r.profile_severity, method: r.profile_method }
          : null,
      recordCount: Number(r.n),
      lastTestAt: r.last_at,
    }))
  }

  /** Test records from all accounts (or one), newest first. */
  listRecordsForAdmin(userId?: string, limit = 5000): AdminRecordRow[] {
    const where = userId ? 'WHERE r.user_id = ?' : ''
    const args = userId ? [userId, limit] : [limit]
    const rows = this.db
      .prepare(
        `SELECT r.*, u.username AS username FROM calibration_records r JOIN users u ON u.id = r.user_id
          ${where} ORDER BY r.taken_at DESC, r.rowid DESC LIMIT ?`,
      )
      .all(...args) as unknown as (RawRecord & { user_id: string; username: string })[]
    return rows.map((r) => ({ ...toRecord(r), userId: r.user_id, username: r.username }))
  }
}
