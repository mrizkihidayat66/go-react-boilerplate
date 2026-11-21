import { Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAuth } from '@/auth/auth-context'
import { DataTable } from '@/design-system/patterns/data-table'
import { PageHeader } from '@/design-system/patterns/page-header'
import { PaginationBar } from '@/design-system/patterns/pagination-bar'
import { Button } from '@/design-system/primitives/button'
import { Input } from '@/design-system/primitives/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design-system/primitives/select'
import { useDocumentTitle } from '@/lib/use-document-title'

import type { ListUsersParams, User } from './api'
import { userColumns } from './components/UserColumns'
import { UserFormDialog } from './components/UserFormDialog'
import { useDeleteUser, useUsersQuery } from './queries'

const emptyParams: ListUsersParams = { search: '', role: '', page: 1 }

/**
 * UsersPage — the reference feature page, and the shape to copy for a new
 * one. It holds nothing but UI state: the filters, the debounced search
 * box, and which dialog is open. Everything the server owns comes from
 * `queries.ts`; every row and cell comes from `components/`.
 */
export function UsersPage() {
  useDocumentTitle('Users')
  const { user: currentUser } = useAuth()

  const [params, setParams] = useState<ListUsersParams>(emptyParams)
  // Debounced search keeps keystrokes from firing a request each keydown.
  const [searchInput, setSearchInput] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setParams((p) => ({ ...p, search: searchInput, page: 1 })), 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const [editing, setEditing] = useState<User | null>(null)
  const [creating, setCreating] = useState(false)

  const list = useUsersQuery(params)
  const remove = useDeleteUser()

  const data = list.data
  const hasFilters = Boolean(params.search || params.role)
  const columns = userColumns({ onEdit: setEditing, onDelete: (u) => remove.mutate(u.id) })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        subtitle={data ? `${data.total} total` : 'Manage user accounts.'}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            New user
          </Button>
        }
      />

      <DataTable
        toolbar={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="text-text-muted absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                placeholder="Search name or email…"
                className="pl-9"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search users"
              />
            </div>
            <Select
              value={params.role || 'all'}
              onValueChange={(v) =>
                setParams({ ...emptyParams, search: params.search, role: v === 'all' ? '' : v })
              }
            >
              <SelectTrigger className="sm:w-40" aria-label="Filter by role">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="admin">Admins</SelectItem>
                <SelectItem value="user">Users</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
        columns={columns}
        rows={data?.users ?? []}
        getRowId={(u) => u.id}
        loading={list.isPending}
        rowClassName={() => (list.isPlaceholderData ? 'opacity-60' : undefined)}
        error={
          list.isError ? (
            <div className="text-destructive flex flex-col items-center gap-3 py-10 text-sm">
              <p>Could not load users.</p>
              <Button variant="outline" size="sm" onClick={() => list.refetch()}>
                Retry
              </Button>
            </div>
          ) : undefined
        }
        empty={
          <div className="text-text-muted flex flex-col items-center gap-2 py-10 text-sm">
            <p>No users found.</p>
            {hasFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchInput('')
                  setParams(emptyParams)
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        }
        footer={
          data && data.users.length > 0 ? (
            <PaginationBar
              page={data.page}
              perPage={data.per_page}
              total={data.total}
              totalPages={data.total_pages}
              busy={list.isPlaceholderData}
              onPageChange={(page) => setParams((p) => ({ ...p, page }))}
            />
          ) : null
        }
      />

      <UserFormDialog open={creating} onOpenChange={setCreating} mode="create" />
      {editing && (
        <UserFormDialog
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          mode="edit"
          user={editing}
          currentUser={currentUser}
        />
      )}
    </div>
  )
}
