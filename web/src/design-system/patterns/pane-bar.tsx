import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * PaneBar — Design-System.md §7.15 (screen-local layouts).
 *
 * The scope line above or below a table: where you are, how many there are,
 * and one switch that changes what the list shows. It is a layout, not a
 * component with data — the page passes the scope sentence, the count and
 * the control.
 *
 * A `top` bar closes with a rule under it; a `bottom` bar opens with a rule
 * above it. The bar wraps rather than clipping, because the count and the
 * switch must both stay reachable on a phone.
 */
function PaneBar({
  scope,
  count,
  children,
  placement = 'top',
  className,
}: {
  /** Where you are — e.g. "Active users" or "Matches for “ada”". */
  scope: React.ReactNode
  /** How many — rendered as text with tabular figures. */
  count?: React.ReactNode
  /** The single control the bar carries — normally a Switch with a label. */
  children?: React.ReactNode
  placement?: 'top' | 'bottom'
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 py-3',
        placement === 'top' ? 'border-divider border-b' : 'border-divider border-t',
        className,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-body text-text-secondary">{scope}</span>
        {count !== undefined && (
          <span className="text-caption text-text-muted tabular">{count}</span>
        )}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  )
}

export { PaneBar }
