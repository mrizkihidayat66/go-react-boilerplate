import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap gap-1 [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        // `destructive-fill`: --destructive is the text red and is too light
        // to carry white text in dark mode (Design-System §2.7).
        destructive: 'border-transparent bg-destructive-fill text-destructive-foreground',
        outline: 'text-foreground',
        success: 'border-status-success-border bg-status-success-surface text-status-success',
        warning: 'border-status-warning-border bg-status-warning-surface text-status-warning',
        info: 'border-status-info-border bg-status-info-surface text-status-info',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
