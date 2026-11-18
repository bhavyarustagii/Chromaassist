import { Router, type Request } from 'express'
import type { ZodType } from 'zod'
import { HttpError } from '../errors.js'
import { idSchema, profileBodySchema } from '../schemas.js'
import type { ProfileRow, ProfileStore } from '../store.js'
import { hashToken, newId, newToken, tokenMatches } from '../tokens.js'

function parse<T>(schema: ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    throw new HttpError(400, 'validation_error', `Invalid ${what}.`, details)
  }
  return result.data
}

/** Public view of a profile. Never includes the token or its hash. */
const publicProfile = (p: ProfileRow) => ({
  id: p.id,
  type: p.type,
  severity: p.severity,
  method: p.method,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
})

export function createProfilesRouter(store: ProfileStore): Router {
  const router = Router()

  const loadProfile = (req: Request): ProfileRow => {
    const id = parse(idSchema, req.params.id, 'profile id')
    const profile = store.get(id)
    if (!profile) throw new HttpError(404, 'not_found', 'Profile not found.')
    return profile
  }

  /** 401 when the header is missing, 403 when it does not match this profile's token. */
  const requireToken = (req: Request, profile: ProfileRow): void => {
    const token = req.header('x-edit-token')
    if (!token) throw new HttpError(401, 'token_required', 'Send your edit token in the x-edit-token header.')
    if (!tokenMatches(token, profile.tokenHash)) throw new HttpError(403, 'forbidden', 'That edit token does not match this profile.')
  }

  router.post('/', (req, res) => {
    const body = parse(profileBodySchema, req.body, 'profile')
    const id = newId()
    const editToken = newToken()
    store.create(id, body, hashToken(editToken), new Date().toISOString())
    res.status(201).json({ id, editToken })
  })

  router.get('/:id', (req, res) => {
    res.json(publicProfile(loadProfile(req)))
  })

  router.put('/:id', (req, res) => {
    const profile = loadProfile(req)
    requireToken(req, profile)
    const body = parse(profileBodySchema, req.body, 'profile')
    store.update(profile.id, body, new Date().toISOString())
    res.json(publicProfile(store.get(profile.id) as ProfileRow))
  })

  router.delete('/:id', (req, res) => {
    const profile = loadProfile(req)
    requireToken(req, profile)
    store.delete(profile.id)
    res.status(204).end()
  })

  return router
}
