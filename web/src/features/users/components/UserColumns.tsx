import { MoreHorizontal, Trash2 } from 'lucide-react'

import { ConfirmDialog } from '@/design-system/patterns/confirm-dialog'
import type { DataTableColumn } from '@/design-system/patterns/data-table'
import { StatusPill } from '@/design-system/patterns/status-pill'
import { Badge } from '@/design-system/primitives/badge'
import { Button } from '@/design-system/primitives/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/design-system/primitives/dropdown-menu'
import { formatDate } from '@/lib/utils'

import type { User } from '../api'

/**
 * The admin table's column set. Presentation only: the page owns the
 * mutations, so Edit and Delete are callbacks.
 *
 * The row menu stays a Radix `DropdownMenu` of `menuitem`s and the delete
 * confirm stays an `alertdialog` — the E2E suite addresses both by role.
 */
export function userColumns({
  onEdit,
  onDelete,
}: {
  onEdit: (user: User) => void
  onDelete: (user: User) => void
}): DataTableColumn<User>[] {
  return [
    { id: 'name', header: 'Name', cell: (u) => <span className="font-medium">{u.name}</span> },
    { id: 'email', header: 'Email', cell: (u) => <span className="text-text-muted">{u.email}</span> },
    {
      id: 'role',
      header: 'Role',
      cell: (u) => (
        <Badge variant={u.role === 'admin' ? 'default' : 'secondary'} className="capitalize">
          {u.role}
        </Badge>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (u) => (
        <StatusPill
          status={u.is_active ? 'active' : 'disabled'}
          label={u.is_active ? 'Active' : 'Disabled'}
        />
      ),
    },
    {
      id: 'created',
      header: 'Created',
      hideBelow: 'md',
      cell: (u) => <span className="text-text-muted">{formatDate(u.created_at)}</span>,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      headClassName: 'w-10',
      cell: (u) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for ${u.name}`}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(u)}>Edit</DropdownMenuItem>
            <ConfirmDialog
              trigger={
                <DropdownMenuItem
                  variant="destructive"
                  className="w-full justify-start"
                  onSelect={(e) => e.preventDefault()}
                >
                  <Trash2 className="size-4" />
                  Delete
                </DropdownMenuItem>
              }
              title={`Delete ${u.name}?`}
              description="This permanently removes the user and signs them out everywhere. This action cannot be undone."
              confirmLabel="Delete"
              onConfirm={() => onDelete(u)}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]
}
