import type { Db } from './db.js'
import type { ProfileBody } from './schemas.js'

export interface ProfileRow {
  id: string
  type: ProfileBody['type']
  severity: number
  method: ProfileBody['method']
  tokenHash: string
  createdAt: string
  updatedAt: string
}

interface RawRow {
  id: string
  type: ProfileBody['type']
  severity: number
  method: ProfileBody['method']
  token_hash: string
  created_at: string
  updated_at: string
}

/** All SQL lives here and uses bound parameters only. */
export class ProfileStore {
  private readonly insertStmt
  private readonly getStmt
  private readonly updateStmt
  private readonly deleteStmt

  constructor(db: Db) {
    this.insertStmt = db.prepare(
      'INSERT INTO profiles (id, type, severity, method, token_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    this.getStmt = db.prepare('SELECT * FROM profiles WHERE id = ?')
    this.updateStmt = db.prepare('UPDATE profiles SET type = ?, severity = ?, method = ?, updated_at = ? WHERE id = ?')
    this.deleteStmt = db.prepare('DELETE FROM profiles WHERE id = ?')
  }

  create(id: string, body: ProfileBody, tokenHash: string, now: string): void {
    this.insertStmt.run(id, body.type, body.severity, body.method, tokenHash, now, now)
  }

  get(id: string): ProfileRow | undefined {
    const r = this.getStmt.get(id) as RawRow | undefined
    return r && { id: r.id, type: r.type, severity: r.severity, method: r.method, tokenHash: r.token_hash, createdAt: r.created_at, updatedAt: r.updated_at }
  }

  update(id: string, body: ProfileBody, now: string): void {
    this.updateStmt.run(body.type, body.severity, body.method, now, id)
  }

  delete(id: string): void {
    this.deleteStmt.run(id)
  }
}
