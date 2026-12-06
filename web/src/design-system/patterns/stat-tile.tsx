import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * StatTile — Design-System.md §7.4.
 *
 * Card elevation, `text-micro` uppercase label on top and a `text-stat`
 * value below, with an optional delta or hint line in a status colour and
 * an optional icon top-right. Values use tabular figures so a row of tiles
 * lines up down the page.
 *
 * Not yet consumed by a page in this starter — the dashboard's tiles are
 * informational cards, not metrics. The users feature is the first
 * intended consumer.
 */
function StatTile({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ReactNode
  tone?: 'default' | 'success' | 'warning' | 'danger'
  className?: string
}) {
  const toneClass = {
    default: 'text-text-muted',
    success: 'text-status-success',
    warning: 'text-status-warning',
    danger: 'text-status-danger',
  }[tone]

  return (
    <div
      className={cn(
        'bg-surface-raised border-border shadow-raised flex min-h-[var(--stat-tile-height)] flex-col justify-between rounded-[var(--radius-card)] border p-[var(--card-padding)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-micro text-text-muted">{label}</p>
        {icon && <span className="text-text-muted [&>svg]:size-5">{icon}</span>}
      </div>
      <div className="mt-3">
        <p className="text-stat text-text tabular">{value}</p>
        {hint && <p className={cn('text-caption mt-1', toneClass)}>{hint}</p>}
      </div>
    </div>
  )
}

export { StatTile }
