import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
  {
    variants: {
      variant: {
        // Hover/press step through the accent's own roles rather than an
        // opacity change, so the fill stays on-palette (Design-System §7.1).
        default: 'bg-primary text-primary-foreground shadow-accent hover:bg-accent-hover active:bg-accent-active',
        // `destructive-fill`, not `destructive`: the latter is the TEXT red,
        // which is a light red in dark mode and measures 2.89:1 under white.
        destructive: 'bg-destructive-fill text-destructive-foreground hover:bg-destructive-fill/90',
        outline: 'border border-input bg-background hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        // `accent-text`, not `primary`: --primary is a fill role, and as text
        // it measures 3.18:1 on the dark surface (Design-System §2.2).
        link: 'text-accent-text underline-offset-4 hover:underline',
      },
      size: {
        // Heights come from the density tokens (Design-System §4.2), not
        // from Tailwind's own scale, so retuning density retunes every
        // control in the app at once.
        default: 'h-[var(--control-height)] px-4 py-2',
        sm: 'h-[var(--control-height-sm)] rounded-md px-3 text-xs',
        lg: 'h-[var(--control-height-lg)] rounded-md px-6',
        icon: 'size-[var(--control-height)]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
