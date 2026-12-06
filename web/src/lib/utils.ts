import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * `tailwind-merge` does not know this project's custom type scale
 * (`text-h1`, `text-body`, `text-caption`, …), so out of the box it
 * classifies those names as *text colours*: merging `text-caption` with
 * `text-text-muted` drops one of them, and a component that passes
 * `text-body` through `cn()` silently loses its own foreground colour.
 * Teaching it the font-size group keeps both classes — the size from the
 * scale and the colour from the palette — and makes it safe to pass a
 * scale utility through a component's `className` prop.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: ['display', 'h1', 'h2', 'h3', 'h4', 'body-lg', 'body', 'caption', 'micro', 'stat'],
        },
      ],
    },
  },
})

/** Merge Tailwind classes with conflict resolution (shadcn convention). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Format an ISO date string as a compact locale date. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
