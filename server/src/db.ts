import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export type Db = DatabaseSync

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profiles (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL CHECK (type IN ('protan','deutan','tritan','normal')),
  severity    REAL NOT NULL CHECK (severity >= 0 AND severity <= 1),
  method      TEXT NOT NULL CHECK (method IN ('calibration','manual')),
  token_hash  TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id                 TEXT PRIMARY KEY,
  username           TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash      TEXT NOT NULL,
  profile_type       TEXT CHECK (profile_type IN ('protan','deutan','tritan','normal')),
  profile_severity   REAL CHECK (profile_severity >= 0 AND profile_severity <= 1),
  profile_method     TEXT CHECK (profile_method IN ('calibration','manual')),
  profile_updated_at TEXT,
  created_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('verify','reset')),
  email      TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);
CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens(user_id, kind);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS calibration_records (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  taken_at   TEXT NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('ok','inconclusive')),
  type       TEXT CHECK (type IN ('protan','deutan','tritan','normal')),
  severity   REAL CHECK (severity >= 0 AND severity <= 1),
  thr_l      REAL NOT NULL,
  thr_m      REAL NOT NULL,
  thr_s      REAL NOT NULL,
  sev_l      REAL NOT NULL,
  sev_m      REAL NOT NULL,
  sev_s      REAL NOT NULL,
  trials     INTEGER NOT NULL,
  duration_s INTEGER
);
CREATE INDEX IF NOT EXISTS records_user_time ON calibration_records(user_id, taken_at DESC);`

/** Adds columns introduced after the first release, so an existing database file keeps working. */
function migrate(db: Db): void {
  const columns = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name)
  if (!columns.includes('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT')
  if (!columns.includes('email_verified_at')) db.exec('ALTER TABLE users ADD COLUMN email_verified_at TEXT')
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email COLLATE NOCASE) WHERE email IS NOT NULL')
}

/** Opens (and creates) the database. ':memory:' gives a throwaway database for tests. */
export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(SCHEMA)
  migrate(db)
  return db
}
