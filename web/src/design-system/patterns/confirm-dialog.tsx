import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog'
import * as React from 'react'

import { Button } from '@/design-system/primitives/button'
import { cn } from '@/lib/utils'

const overlayClassName =
  'fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'

/**
 * ConfirmDialog — Design-System.md §7.8 (overlays) and §7.9.
 *
 * A modal for confirms and short actions only, never for a create/edit
 * form. Built on Radix's AlertDialog, so it carries `role="alertdialog"`,
 * requires an explicit choice (an outside click does not dismiss it) and
 * returns focus to the trigger.
 *
 * Two ways in, one implementation:
 *   * `trigger` — uncontrolled, for a confirm that lives inside a row's
 *     dropdown menu (the menu item is the trigger).
 *   * `open` / `onOpenChange` — controlled, for a page-level confirm that
 *     one state slot drives (a bulk action, a header button).
 *
 * The confirm button names the verb ("Delete", not "OK"), and `pending`
 * disables both buttons while the mutation is in flight.
 *
 * This used to live in `primitives/dialog.tsx`. It is a composition of the
 * dialog primitive, a button and page copy, so it belongs with the
 * patterns; the export name and behaviour are unchanged.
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
  onConfirm: () => void | Promise<void>
}) {
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && (
        <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger>
      )}
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className={overlayClassName} />
        <AlertDialogPrimitive.Content
          className={cn(
            'bg-surface-raised border-border shadow-float fixed top-1/2 left-1/2 z-50 grid w-full max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-[var(--radius-card)] border p-6 duration-[var(--dur-base)]',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          )}
        >
          <AlertDialogPrimitive.Title className="text-h3 text-text">
            {title}
          </AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description className="text-body text-text-muted">
            {description}
          </AlertDialogPrimitive.Description>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="outline" disabled={pending}>
                {cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action asChild onClick={() => void onConfirm()}>
              <Button variant={destructive ? 'destructive' : 'default'} disabled={pending}>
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
