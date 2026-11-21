import { CircleAlert } from 'lucide-react'
import * as React from 'react'

import { Label } from '@/design-system/primitives/label'
import { cn } from '@/lib/utils'

/**
 * FormField — Design-System.md §7.2.
 *
 * Label above the control (never a placeholder standing in for a label),
 * helper text below, and an error that replaces the helper in the danger
 * colour, prefixed with an icon so a failure is never communicated by
 * colour alone.
 *
 * The control receives `id`, `aria-invalid` and `aria-describedby` through
 * `cloneElement`. That is what makes the `<Label htmlFor>` binding work:
 * without the id, `getByLabel` in the E2E suite cannot find the input.
 *
 * `required` sets `aria-required` and nothing visible. A literal `*` in the
 * label would join the accessible name ("Name*") and break the suite's
 * `getByLabel('Name', { exact: true })` lookups, so the requirement is
 * announced through ARIA instead of a character.
 */
function FormField({
  id,
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  id: string
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  required?: boolean
  children: React.ReactNode
  className?: string
}) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={id}>{label}</Label>

      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
            id,
            'aria-invalid': error ? true : undefined,
            'aria-required': required ? true : undefined,
            'aria-describedby': describedBy,
          })
        : children}

      {error ? (
        <p id={errorId} className="text-destructive flex items-center gap-1.5 text-sm">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-text-muted text-sm">
          {hint}
        </p>
      ) : null}
      {/* `text-sm`, not `text-caption`: the pages this replaces used text-sm,
          and this phase is a structural move, not a redesign. */}
    </div>
  )
}

export { FormField }
