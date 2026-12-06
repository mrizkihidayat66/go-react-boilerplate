import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/design-system/primitives/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/design-system/primitives/dialog'
import { Input } from '@/design-system/primitives/input'
import { Label } from '@/design-system/primitives/label'

/**
 * ReauthDialog — Design-System.md §7.13 (re-authentication).
 *
 * A confirmation for an action that changes who can sign in or what a
 * session can do. It asks for the **current password** — this starter has
 * no TOTP — and it states why it is asking.
 *
 * The copy rule is part of the contract: the dialog **never says "session
 * expired"**. The session is fine; the action is the thing that needs a
 * second proof. Saying the session expired would send the operator looking
 * for a problem that does not exist.
 *
 * `onConfirm` may throw to report a rejected password. The thrown message
 * is shown inline with an icon, so the failure is never colour alone.
 */
function ReauthDialog({
  open,
  onOpenChange,
  reason,
  actionLabel = 'Confirm',
  title = "Confirm it's you",
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Why the console is asking. A sentence, in the operator's terms. */
  reason: string
  /** The verb on the confirm button — "Change email", not "OK". */
  actionLabel?: string
  title?: string
  onConfirm: (password: string) => void | Promise<void>
}) {
  const passwordId = React.useId()
  const errorId = `${passwordId}-error`
  const [password, setPassword] = React.useState('')
  const [show, setShow] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  React.useEffect(() => {
    if (!open) {
      setPassword('')
      setError(null)
      setShow(false)
      setPending(false)
    }
  }, [open])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!password || pending) return

    setPending(true)
    setError(null)
    try {
      await onConfirm(password)
      onOpenChange(false)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'That password was not accepted. Check it and try again.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{reason}</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor={passwordId}>Current password</Label>
            <div className="relative">
              <Input
                id={passwordId}
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setShow((value) => !value)}
                aria-label={show ? 'Hide password' : 'Show password'}
                className="text-text-muted hover:text-text focus-visible:outline-accent absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md focus-visible:outline-2 focus-visible:-outline-offset-2"
              >
                {show ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {error && (
              <p id={errorId} role="alert" className="text-destructive flex items-center gap-1.5 text-sm">
                <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!password || pending}>
              {pending ? 'Confirming…' : actionLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export { ReauthDialog }
