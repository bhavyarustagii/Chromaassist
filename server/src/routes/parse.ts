import type { ZodType } from 'zod'
import { HttpError } from '../errors.js'

export function parse<T>(schema: ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    throw new HttpError(400, 'validation_error', `Invalid ${what}.`, details)
  }
  return result.data
}
