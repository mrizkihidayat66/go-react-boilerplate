import { Badge } from '@/design-system/primitives/badge'

/**
 * The status vocabulary a backend typically emits. Each tone resolves to a
 * status triple in the design tokens (Design-System.md §2.6), so a pill is
 * always readable in both themes.
 */
export type StatusTone = 'success' | 'warning' | 'info' | 'danger' | 'neutral'

const toneToVariant = {
  success: 'success',
  warning: 'warning',
  info: 'info',
  danger: 'destructive',
  neutral: 'secondary',
} as const

/**
 * Maps a backend status string onto a tone. Unknown values fall back to
 * neutral rather than inventing a colour, so a new backend status shows up
 * as a readable grey pill instead of an unstyled one.
 */
export function statusTone(status: string): StatusTone {
  switch (status) {
    case 'active':
    case 'online':
    case 'enabled':
    case 'success':
    case 'completed':
    case 'delivered':
      return 'success'
    case 'pending':
    case 'queued':
    case 'warning':
      return 'warning'
    case 'processing':
    case 'running':
    case 'info':
      return 'info'
    case 'disabled':
    case 'failed':
    case 'error':
    case 'danger':
      return 'danger'
    default:
      return 'neutral'
  }
}

/**
 * StatusPill — Design-System.md §7.6.
 *
 * Always renders the label, never colour alone, so the state is readable
 * without perceiving hue. The dot is only useful when the pill floats free
 * of a labelled column; under a "Status" header it is redundant.
 *
 * Pass `tone` to override the string mapping (e.g. when a page already
 * knows the state is healthy) and `label` when the display text differs
 * from the backend value.
 */
function StatusPill({
  status,
  label,
  tone,
  withDot = false,
}: {
  status: string
  label?: React.ReactNode
  tone?: StatusTone
  withDot?: boolean
}) {
  return (
    <Badge variant={toneToVariant[tone ?? statusTone(status)]}>
      {withDot && <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}
      {label ?? status}
    </Badge>
  )
}

export { StatusPill }
