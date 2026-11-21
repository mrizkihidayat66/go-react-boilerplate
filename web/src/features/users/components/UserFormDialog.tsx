import { Loader2 } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { FormField } from '@/design-system/patterns/form-field'
import { Button } from '@/design-system/primitives/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/design-system/primitives/dialog'
import { Input } from '@/design-system/primitives/input'
import { Label } from '@/design-system/primitives/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design-system/primitives/select'

import type { User } from '../api'
import { applyUserFormError, useCreateUser, useUpdateUser } from '../queries'
import { userFormResolver, type UserFormMode, type UserFormValues } from '../schemas'

/**
 * UserFormDialog — create or edit one account.
 *
 * Owns its form state and mutation; the page only decides when it is open
 * and which account it edits. The password is required on create and
 * optional on edit — see `schemas.ts`.
 *
 * Self-lockout guard: the Status field is disabled when editing yourself,
 * so an admin cannot deactivate their own account from here.
 */
export function UserFormDialog({
  open,
  onOpenChange,
  mode,
  user,
  currentUser,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: UserFormMode
  user?: User
  currentUser?: User | null
}) {
  const create = useCreateUser()
  const update = useUpdateUser()
  const pending = create.isPending || update.isPending

  const isSelf = user !== undefined && user.id === currentUser?.id

  // One resolver per mode; memoised so react-hook-form keeps its instance.
  const resolver = useMemo(() => userFormResolver(mode), [mode])

  // The values the form starts from: the edited account, or blanks for a
  // new one. Reset back to these when the dialog closes.
  const initialValues = useMemo<UserFormValues>(
    () => ({
      name: user?.name ?? '',
      email: user?.email ?? '',
      role: user?.role ?? 'user',
      is_active: user?.is_active ?? true,
      password: '',
    }),
    [user],
  )

  const form = useForm<UserFormValues>({
    resolver,
    defaultValues: initialValues,
  })

  // Closing the dialog — whether by success, Cancel, Escape or the
  // overlay — discards what was typed. Without this the create dialog is
  // reused between openings (the page keeps it mounted) and reopens
  // showing the previous account's values.
  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        form.reset(initialValues)
        create.reset()
        update.reset()
      }
      onOpenChange(next)
    },
    [create, form, initialValues, onOpenChange, update],
  )

  const submit = form.handleSubmit((values) => {
    const callbacks = {
      onSuccess: () => handleOpenChange(false),
      onError: (err: unknown) => applyUserFormError(err, form.setError),
    }

    if (mode === 'create') {
      create.mutate(
        {
          name: values.name,
          email: values.email,
          password: values.password ?? '',
          role: values.role,
          is_active: values.is_active,
        },
        callbacks,
      )
      return
    }

    update.mutate(
      {
        id: user!.id,
        // Partial update: omit the password when left blank.
        input: {
          name: values.name,
          email: values.email,
          role: values.role,
          is_active: values.is_active,
          ...(values.password ? { password: values.password } : {}),
        },
      },
      callbacks,
    )
  })

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'New user' : `Edit ${user?.name}`}</DialogTitle>
          <DialogDescription>
            {mode === 'create'
              ? 'Create a user account with a temporary password.'
              : 'Update account details, role or status.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField id="user-name" label="Name" error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} />
          </FormField>

          <FormField id="user-email" label="Email" error={form.formState.errors.email?.message}>
            <Input type="email" {...form.register('email')} />
          </FormField>

          <FormField
            id="user-password"
            label={mode === 'create' ? 'Password' : 'New password'}
            hint={mode === 'edit' ? 'Leave blank to keep the current password.' : undefined}
            error={form.formState.errors.password?.message}
          >
            <Input
              type="password"
              autoComplete="new-password"
              placeholder={mode === 'edit' ? 'Leave blank to keep current' : undefined}
              {...form.register('password')}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={form.watch('role')}
                onValueChange={(v) => form.setValue('role', v as 'user' | 'admin')}
              >
                <SelectTrigger aria-label="Role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              {form.formState.errors.role && (
                <p className="text-destructive text-sm">{form.formState.errors.role.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={form.watch('is_active') ? 'active' : 'disabled'}
                onValueChange={(v) => form.setValue('is_active', v === 'active')}
                disabled={isSelf} // cannot deactivate yourself
              >
                <SelectTrigger aria-label="Status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="disabled">Disabled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {mode === 'create' ? 'Create' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
