// Users feature — server state. Components call these hooks; they never
// touch the API module or TanStack Query keys directly, so the cache
// contract lives in exactly one place.
//
// Every success and failure toast for a user mutation is emitted from
// here, so no page or dialog has to know what an ApiError looks like.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { applyFieldErrors } from '@/lib/form-errors'
import { ApiError } from '@/lib/http'

import { usersApi, type CreateUserInput, type ListUsersParams, type UpdateUserInput } from './api'
import type { UserFormValues } from './schemas'

/**
 * Every users cache entry hangs off `['users']`, so one invalidation
 * refreshes the table, the dashboard's recent list and anything else that
 * reads accounts.
 */
export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: ListUsersParams) => [...userKeys.lists(), params] as const,
  recent: () => [...userKeys.all, 'recent'] as const,
}

/** The server's message when it sent one, a neutral fallback otherwise. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  return err instanceof ApiError ? err.message : fallback
}

/** The form fields that can render an inline error. */
const USER_FORM_FIELDS = ['name', 'email', 'role', 'password'] as const

/**
 * Maps a failed user mutation onto the form: 422 field errors go to the
 * matching inputs, 409 marks the email as taken, anything else becomes a
 * toast. `is_active` is not in the list — it has no visible error slot —
 * so a message about it becomes a toast rather than vanishing.
 */
export function applyUserFormError(
  err: unknown,
  setError: (field: keyof UserFormValues, error: { message: string }) => void,
) {
  if (err instanceof ApiError && err.isValidation) {
    // Field errors map onto the inputs they name; any that matches no
    // visible field is toasted rather than dropped.
    applyFieldErrors(err.fieldErrors, USER_FORM_FIELDS, setError)
    // A 422 with no field map at all: say something rather than leaving
    // the user staring at an unchanged dialog.
    if (Object.keys(err.fieldErrors ?? {}).length === 0) {
      toast.error(err.message)
    }
    return
  }
  if (err instanceof ApiError && err.status === 409) {
    setError('email', { message: 'This email is already taken.' })
    return
  }
  toast.error(apiErrorMessage(err))
}

/**
 * The admin table. `keepPreviousData` keeps the current page on screen
 * (dimmed by the caller) while the next one loads, instead of collapsing
 * to the skeleton.
 */
export function useUsersQuery(params: ListUsersParams) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: () => usersApi.list(params),
    placeholderData: keepPreviousData,
  })
}

/** The dashboard's "recent users" card; only fetched for admins. */
export function useRecentUsersQuery(enabled: boolean) {
  return useQuery({
    queryKey: userKeys.recent(),
    queryFn: () => usersApi.recent(),
    enabled,
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => usersApi.remove(id),
    onSuccess: () => {
      toast.success('User deleted.')
      void queryClient.invalidateQueries({ queryKey: userKeys.all })
    },
    onError: (err) => {
      // Deleting the last admin or yourself comes back as a 422 with the
      // reason in the field errors.
      if (err instanceof ApiError && err.isValidation) {
        const first = Object.values(err.fieldErrors ?? {})[0]
        toast.error(first?.[0] ?? 'Could not delete the user.')
      } else {
        toast.error(apiErrorMessage(err))
      }
    },
  })
}

export function useCreateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateUserInput) => usersApi.create(input),
    onSuccess: () => {
      toast.success('User created.')
      invalidateUsers(queryClient)
    },
  })
}

export function useUpdateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateUserInput }) =>
      usersApi.update(id, input),
    onSuccess: () => {
      toast.success('User updated.')
      invalidateUsers(queryClient)
    },
  })
}

/** The table plus `['me']`, since an edit may have changed the signed-in user. */
function invalidateUsers(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: userKeys.all })
  void queryClient.invalidateQueries({ queryKey: ['me'] })
}
