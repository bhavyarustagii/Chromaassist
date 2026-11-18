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
