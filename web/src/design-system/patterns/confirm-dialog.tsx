import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog'
import { TriangleAlert } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/design-system/primitives/button'
import { Input } from '@/design-system/primitives/input'
import { Label } from '@/design-system/primitives/label'
import { cn } from '@/lib/utils'

const overlayClassName =
  'fixed inset-0 z-50 bg-overlay data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'

/**
 * ConfirmDialog — Design-System.md §7.12 (confirmation dialogs).
 *
 * A modal for confirms and short actions only, never for a create/edit
 * form. Built on Radix's AlertDialog, so it carries `role="alertdialog"`,
 * requires an explicit choice (an outside click does not dismiss it) and
 * returns focus to the trigger.
 *
 * **Destructive is visually distinct, never merely red** (Design-System
 * §1, rule 7). A destructive confirm carries a warning icon beside its
 * title and states what will change in a tinted consequence block *before*
 * the confirm button can be pressed. The colour is one signal among
 * three — icon, heading and sentence — so the dialog is still legible when
 * hue is not perceived.
 *
 * For an action the console cannot undo, pass `confirmPhrase`: the confirm
 * button stays disabled until the operator types the phrase. Typing cannot
 * be done without reading what the dialog refers to, which is the point
 * (Design-System §7.12).
 *
 * Two ways in, one implementation:
 *   * `trigger` — uncontrolled, for a confirm that lives inside a row's
 *     dropdown menu (the menu item is the trigger).
 *   * `open` / `onOpenChange` — controlled, for a page-level confirm that
 *     one state slot drives (a bulk action, a header button).
 *
 * The confirm button names the verb ("Delete", not "OK"), and `pending`
 * disables both buttons while the mutation is in flight.
 */
function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
  pending = false,
  confirmPhrase,
  onConfirm,
}: {
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  /** Disables both buttons while the confirmed action is running. */
  pending?: boolean
  /**
   * When set, the confirm button stays disabled until the operator types
   * this phrase exactly. Use it for an action that cannot be undone.
   */
  confirmPhrase?: string
  onConfirm: () => void | Promise<void>
}) {
  const phraseId = React.useId()
  const [typed, setTyped] = React.useState('')

  const handleOpenChange = (next: boolean) => {
    if (!next) setTyped('')
    onOpenChange?.(next)
  }

  const phraseMatches = confirmPhrase === undefined || typed === confirmPhrase

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      {trigger && (
        <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger>
      )}
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className={overlayClassName} />
        <AlertDialogPrimitive.Content
          className={cn(
            'bg-surface-raised border-border shadow-float fixed top-1/2 left-1/2 z-50 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-[var(--radius-card)] border p-[var(--card-padding)] duration-[var(--dur-base)]',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          )}
        >
          <div className="flex items-start gap-2">
            {destructive && (
              <TriangleAlert
                className="text-status-danger mt-0.5 size-5 shrink-0"
                aria-hidden="true"
              />
            )}
            <AlertDialogPrimitive.Title className="text-h3 text-text">
              {title}
            </AlertDialogPrimitive.Title>
          </div>

          {destructive ? (
            <AlertDialogPrimitive.Description asChild>
              <div className="border-status-danger-border bg-status-danger-surface rounded-md border p-3">
                <p className="text-status-danger text-caption font-semibold">What will change</p>
                <p className="text-text-secondary text-body mt-1">{description}</p>
              </div>
            </AlertDialogPrimitive.Description>
          ) : (
            <AlertDialogPrimitive.Description className="text-body text-text-muted">
              {description}
            </AlertDialogPrimitive.Description>
          )}

          {confirmPhrase !== undefined && (
            <div className="space-y-2">
              <Label htmlFor={phraseId}>
                Type {confirmPhrase} to confirm
              </Label>
              <Input
                id={phraseId}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={confirmPhrase}
              />
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="outline" disabled={pending}>
                {cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action asChild onClick={() => void onConfirm()}>
              <Button
                variant={destructive ? 'destructive' : 'default'}
                disabled={pending || !phraseMatches}
              >
                {confirmLabel}
              </Button>
            </AlertDialogPrimitive.Action>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  )
}

export { ConfirmDialog }
