import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * FormSection — Design-System.md §7.17 (composed primitives).
 *
 * A titled group inside a form. The section owns the top divider and the
 * vertical rhythm; it has no card and no padding of its own, because a
 * form section inside a card is not a second card (Design-System §5.2).
 *
 * The title carries a 3px accent edge. Without it the title is the same
 * size and weight as the first field's label, and the group reads as a
 * label with no control under it.
 */
function FormSection({
  title,
  description,
  children,
  className,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'border-divider border-t pt-5 first:border-t-0 first:pt-0',
        className,
      )}
    >
      {title && (
        <h2 className="text-h4 text-text mb-4 flex items-center gap-2">
          <span className="bg-accent-decor h-3.5 w-[3px] shrink-0 rounded-sm" aria-hidden="true" />
          {title}
        </h2>
      )}
      {description && <p className="text-caption text-text-muted mb-4">{description}</p>}
      <div className="space-y-[var(--field-gap)]">{children}</div>
    </section>
  )
}

export { FormSection }
