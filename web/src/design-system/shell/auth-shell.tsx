import * as React from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/design-system/primitives/card'

/**
 * AuthShell — Design-System.md §7.7 (shell).
 *
 * The centred card that `/login` and `/register` share: a muted
 * full-viewport background, a `max-w-sm` card with a title, a description,
 * the form, and an optional footer line for the cross-link to the other
 * page.
 *
 * The two pages differed only in copy and in the form they render, so a
 * shared shell is a real extraction rather than a forced one. The title is
 * a `CardTitle` (a `div`), not an `h1`: that is what both pages rendered
 * before, and the E2E suite does not address the auth pages by heading, so
 * the accessible structure is unchanged.
 */
function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: React.ReactNode
  description: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="bg-muted flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {children}
          {footer && (
            <p className="text-muted-foreground mt-4 text-center text-sm">{footer}</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export { AuthShell }
