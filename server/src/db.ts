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
);`

/** Opens (and creates) the database. ':memory:' gives a throwaway database for tests. */
export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec(SCHEMA)
  return db
}
