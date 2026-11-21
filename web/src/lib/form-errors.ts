// Maps the server's 422 field errors onto a form's own field names.
//
// The API keys its error map by JSON field name (`new_password`). An older
// server build keyed it by the lowercased Go struct field instead
// (`newpassword`), so a key could match no input at all and the message
// vanished. Keys are compared with case and separators stripped, and a
// key that still matches nothing the form renders becomes a toast — a
// validation error the user cannot see is the same as no error at all.

import { toast } from 'sonner'

import type { FieldErrors } from './http'

/**
 * Comparison key for a field name: `new_password`, `newPassword` and the
 * server's legacy lowercased `newpassword` all become `newpassword`.
 */
export function normaliseFieldKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/**
 * Applies a 422 `errors` map to the fields a form actually renders.
 *
 * `fields` is the allow-list of visible fields: each server key that
 * normalises onto one of them sets that field's error. Every other key is
 * shown as a toast instead of disappearing into form state nobody
 * displays.
 */
export function applyFieldErrors<Field extends string>(
  fieldErrors: FieldErrors | undefined,
  fields: readonly Field[],
  setError: (field: Field, error: { message: string }) => void,
): void {
  const fieldByKey = new Map(fields.map((field) => [normaliseFieldKey(field), field]))
  const unmatched: string[] = []

  for (const [key, messages] of Object.entries(fieldErrors ?? {})) {
    const message = messages[0]
    if (!message) continue

    const field = fieldByKey.get(normaliseFieldKey(key))
    if (field) {
      setError(field, { message })
    } else if (!unmatched.includes(message)) {
      unmatched.push(message)
    }
  }

  if (unmatched.length > 0) {
    toast.error(unmatched.join(' '))
  }
}
