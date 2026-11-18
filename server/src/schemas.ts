import { z } from 'zod'

export const CVD_TYPES = ['protan', 'deutan', 'tritan', 'normal'] as const
export const METHODS = ['calibration', 'manual'] as const

/** Body for POST and PUT. Unknown keys are rejected. */
export const profileBodySchema = z
  .object({
    type: z.enum(CVD_TYPES),
    severity: z.number().min(0).max(1),
    method: z.enum(METHODS),
  })
  .strict()

export const idSchema = z.uuid()

export type ProfileBody = z.infer<typeof profileBodySchema>

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Use at least 3 characters.')
  .max(24, 'Use at most 24 characters.')
  .regex(/^[A-Za-z0-9_.-]+$/, 'Use letters, numbers, dots, dashes and underscores only.')

export const emailSchema = z
  .string()
  .trim()
  .max(254, 'That email is too long.')
  .pipe(z.email('Enter a valid email address.'))

export const registerSchema = z
  .object({
    username: usernameSchema,
    password: z.string().min(8, 'Use at least 8 characters.').max(128, 'Use at most 128 characters.'),
    email: emailSchema.optional(),
  })
  .strict()

/** "username" may hold the username or the email address. Usernames cannot contain "@". */
export const loginSchema = z
  .object({
    username: z.string().trim().min(3).max(254),
    password: z.string().min(1).max(128),
  })
  .strict()

export const emailBodySchema = z.object({ email: emailSchema }).strict()
export const forgotSchema = z.object({ email: emailSchema }).strict()
export const tokenBodySchema = z.object({ token: z.string().min(20).max(200) }).strict()
export const resetSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: z.string().min(8, 'Use at least 8 characters.').max(128, 'Use at most 128 characters.'),
  })
  .strict()

export const credentialsSchema = z
  .object({
    username: usernameSchema,
    password: z.string().min(8, 'Use at least 8 characters.').max(128, 'Use at most 128 characters.'),
  })
  .strict()

const unit = z.number().min(0).max(1)
const axisNumbers = z.object({ L: unit, M: unit, S: unit }).strict()

/** One finished calibration run. Thresholds and severities are per cone axis. */
export const recordBodySchema = z
  .object({
    takenAt: z.iso.datetime().optional(),
    status: z.enum(['ok', 'inconclusive']),
    type: z.enum(CVD_TYPES).nullable(),
    severity: unit.nullable(),
    thresholds: axisNumbers,
    severities: axisNumbers,
    trials: z.number().int().min(0).max(1000),
    durationSec: z.number().int().min(0).max(86_400).nullable().optional(),
  })
  .strict()

export type Credentials = z.infer<typeof credentialsSchema>
export type RecordBody = z.infer<typeof recordBodySchema>
