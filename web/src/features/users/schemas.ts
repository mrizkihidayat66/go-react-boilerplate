// Users feature — the create/edit form contract.
//
// Pure: no React, no fetch. The zod messages mirror what the server
// returns so a client-side failure and a server-side failure read the
// same to the user.

import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

// Base schema: password is optional here (blank = keep the current one on
// edit). The mode-specific "required on create" rule is layered on by
// `userFormResolver`, so the inferred type stays stable across both modes.
export const userFormSchema = z.object({
  name: z.string().min(2, 'Must be at least 2 characters.').max(255, 'Must be at most 255 characters.'),
  email: z.string().email('Must be a valid email address.').max(255),
  role: z.enum(['user', 'admin']),
  is_active: z.boolean(),
  password: z
    .string()
    .min(8, 'Must be at least 8 characters.')
    .max(72, 'Must be at most 72 characters.')
    .or(z.literal(''))
    .optional(),
})

export type UserFormValues = z.infer<typeof userFormSchema>

/** A new account needs a password; an edit may leave it blank. */
export type UserFormMode = 'create' | 'edit'

/**
 * The resolver for the create/edit dialog. Build it per mode — the dialog
 * memoises it so react-hook-form does not re-validate on every render.
 */
export function userFormResolver(mode: UserFormMode) {
  return zodResolver(
    userFormSchema.superRefine((values, ctx) => {
      if (mode === 'create' && !values.password) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: 'A password is required when creating a user.',
        })
      }
    }),
  )
}
