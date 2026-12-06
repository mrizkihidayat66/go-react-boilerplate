import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/design-system/primitives/tooltip'
import { cn } from '@/lib/utils'

/**
 * HelpTooltip — Design-System.md §7.17.
 *
 * A `?` beside a card title that explains the figure next to it. Hover or
 * keyboard focus reveals the sentence; it is never inline text truncated
 * with an ellipsis, because a sentence nobody can finish reading is worse
 * than no sentence.
 *
 * The trigger is a real `<button>`, so it is reachable by keyboard and the
 * explanation is available without a pointer. Its accessible name is the
 * explanation (or an explicit `label`), so a screen reader announces the
 * same fact the tooltip shows.
 */
function HelpTooltip({
  hint,
  label,
  className,
}: {
  /** The sentence shown on hover and focus. */
  hint: string
  /** Accessible name; defaults to the hint itself. */
  label?: string
  className?: string
}) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label ?? hint}
            className={cn(
              'border-border bg-surface-raised text-text-muted hover:text-text hover:border-text-muted focus-visible:outline-accent inline-grid size-[18px] shrink-0 cursor-help place-items-center rounded-full border text-[11px] leading-none font-bold focus-visible:outline-2 focus-visible:outline-offset-2',
              className,
            )}
          >
            ?
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-body max-w-[260px]">
          {hint}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

export { HelpTooltip }
