import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * Toolbar — Design-System.md §7.15 (screen-local layouts).
 *
 * One row of equal-height controls with the actions at the end. The row
 * shrinks instead of wrapping: every field takes a small flex base and
 * gives up width before the row breaks, so a five-control bar plus its
 * buttons stays on one line at tablet widths. Below 576px it collapses to
 * two columns of fields and the actions span the full width.
 *
 * This is chrome, not a data component: it never filters, sorts or fetches.
 * The table or page it sits in owns the query. `DataTable`'s `toolbar` slot
 * is the intended home.
 *
 * Why not a grid: a 12-column grid inside a card gives a numeric field a
 * width too small for its own value and pushes the actions onto a line of
 * their own. Small flex bases let every control shrink instead.
 */
function Toolbar({
  children,
  actions,
  ariaLabel,
  className,
}: {
  children: React.ReactNode
  /** Right-aligned controls — a primary action and its secondary sibling. */
  actions?: React.ReactNode
  ariaLabel?: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'grid grid-cols-2 items-end gap-3 min-[576px]:flex min-[576px]:flex-nowrap min-[576px]:items-end',
        className,
      )}
    >
      {children}
      {actions && (
        <div className="col-span-2 flex items-center justify-end gap-2 min-[576px]:col-span-1 min-[576px]:ml-auto min-[576px]:shrink-0">
          {actions}
        </div>
      )}
    </div>
  )
}

const growClass = {
  // A floor as well as a basis: the bases are small so the row shrinks
  // instead of breaking, but nothing shrinks below what its content needs
  // (a numeric value clipped to "2000(" reads as a broken control).
  default: 'min-[576px]:flex-[1_1_4rem] min-[576px]:min-w-[4.75rem]',
  wide: 'col-span-2 min-[576px]:col-span-1 min-[576px]:flex-[2_1_8rem] min-[576px]:min-w-[8rem]',
  search: 'col-span-2 min-[576px]:col-span-1 min-[576px]:flex-[3_1_10rem] min-[576px]:min-w-[10rem]',
} as const

/**
 * One control in a `Toolbar`. The default base is deliberately small so a
 * crowded bar shrinks rather than wraps; `search` is the free-text field
 * and grows fastest; `wide` is a select whose options carry long labels.
 */
function ToolbarField({
  children,
  grow = 'default',
  className,
}: {
  children: React.ReactNode
  grow?: keyof typeof growClass
  className?: string
}) {
  return (
    <div className={cn('min-w-0', growClass[grow], className)}>
      {children}
    </div>
  )
}

export { Toolbar, ToolbarField }
