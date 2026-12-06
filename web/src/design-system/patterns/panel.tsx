import { RefreshCw, TriangleAlert, Unplug } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/design-system/primitives/button'
import { Skeleton } from '@/design-system/primitives/skeleton'
import { cn } from '@/lib/utils'

/**
 * Panel — Design-System.md §7.11 (panels and degradation states).
 *
 * The component the application is built around: every value a page shows
 * has four possible states, and a read that failed must never be rendered
 * as a read that returned zero.
 *
 * | State         | Renders                                                   |
 * |---------------|-----------------------------------------------------------|
 * | `loaded`      | the value and an optional hint                            |
 * | `stale`       | the value plus `stale 12m` in the warning colour, as text |
 * | `unavailable` | `—`, one sentence of reason and a Retry control           |
 * | `loading`     | a skeleton in the shape of the final layout               |
 *
 * Three rules the component enforces so a caller cannot get them wrong:
 *
 * 1. **An unavailable panel offers no form and no empty state.** "No data"
 *    and "the data could not be read" are different facts; a write under a
 *    read that failed is a write against a database that did not answer.
 * 2. **A missing value is `—`, never `0`.** Zero is a value; unknown is not.
 * 3. **The loading skeleton matches the final layout** — a label bar, a
 *    value bar, a hint bar — never a bare spinner that collapses into a
 *    different shape.
 */
export type PanelState = 'loaded' | 'stale' | 'unavailable' | 'loading'

function Panel({
  label,
  value,
  state = 'loaded',
  age,
  reason,
  hint,
  icon,
  onRetry,
  className,
}: {
  label: string
  value?: React.ReactNode
  state?: PanelState
  /** Required when `state` is `stale`; e.g. `"12m"` renders `stale 12m`. */
  age?: string
  /** Required when `state` is `unavailable`; one short sentence. */
  reason?: string
  hint?: React.ReactNode
  icon?: React.ReactNode
  onRetry?: () => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      aria-busy={state === 'loading' || undefined}
      className={cn(
        'bg-surface-raised border-border shadow-raised flex min-h-[var(--stat-tile-height)] flex-col justify-between rounded-[var(--radius-card)] border p-[var(--card-padding)]',
        state === 'unavailable' && 'border-border-strong border-dashed',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-micro text-text-muted">{label}</p>
        {icon && state !== 'loading' && (
          <span className="text-text-muted [&>svg]:size-5">{icon}</span>
        )}
      </div>

      {state === 'loading' ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3 w-40" />
        </div>
      ) : state === 'unavailable' ? (
        <div className="mt-3 space-y-2">
          <p className="text-stat text-text-muted tabular" aria-hidden="true">
            —
          </p>
          <p className="text-caption text-text-muted flex items-start gap-1.5">
            <Unplug className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>{reason ?? 'This value could not be read.'}</span>
          </p>
          {onRetry && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onRetry}
              aria-label={`Retry ${label}`}
              className="-ml-2"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-stat text-text tabular">{value}</p>
          {state === 'stale' ? (
            <p className="text-caption text-status-warning mt-1 flex items-center gap-1 font-semibold">
              <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
              stale {age ?? 'unknown'}
            </p>
          ) : (
            hint && <p className="text-caption text-text-muted mt-1">{hint}</p>
          )}
        </div>
      )}
    </div>
  )
}

export { Panel }
