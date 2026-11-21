import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/design-system/primitives/button'
import { cn } from '@/lib/utils'

/**
 * PaginationBar — Design-System.md §7.5 (table footer).
 *
 * The footer for a server-paginated table: "Page N of M" on the left and
 * Previous / Next on the right. Renders nothing when there is no data.
 *
 * The wording "Page N of M" is load-bearing — the E2E suite asserts on it —
 * so change the copy and the suite together, never the copy alone.
 *
 * `busy` disables both buttons while the next page is in flight (TanStack
 * Query's `isPlaceholderData`), which stops a fast double-click from
 * skipping a page.
 */
function PaginationBar({
  page,
  perPage,
  total,
  totalPages,
  onPageChange,
  busy = false,
  className,
}: {
  page: number
  perPage: number
  total: number
  totalPages: number
  onPageChange: (page: number) => void
  busy?: boolean
  className?: string
}) {
  if (total === 0) return null

  const pages = Math.max(1, totalPages)
  const first = (page - 1) * perPage + 1
  const last = Math.min(page * perPage, total)

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 pt-4', className)}>
      <p className="text-body text-text-muted">
        Page {page} of {pages}
        <span className="hidden sm:inline">
          {' '}
          · Showing {first}–{last} of {total}
        </span>
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || page >= pages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}

export { PaginationBar }
