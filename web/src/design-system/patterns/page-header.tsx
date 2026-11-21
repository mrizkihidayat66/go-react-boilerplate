import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * PageHeader — Design-System.md §7.7 (shell) and §3.1 (type scale).
 *
 * The block every route opens with: an `h1` title, an optional muted
 * subtitle and an optional right-aligned action slot holding at most one
 * primary button.
 *
 * The `h1` is load-bearing. Every E2E spec finds its page through
 * `getByRole('heading', { name })`, so the title must stay the page's only
 * `h1` and its text must not change when a page adopts this component.
 */
function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="min-w-0 space-y-1">
        <h1 className="text-h1 text-text">{title}</h1>
        {subtitle && <p className="text-body text-text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export { PageHeader }
