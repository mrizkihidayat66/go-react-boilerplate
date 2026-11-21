// Users feature — typed API calls. The only place this feature knows the
// wire format: the URL, the search parameters and the request bodies.
//
// Transport, CSRF and error normalisation live in lib/http.ts. Caching,
// invalidation and error presentation live in queries.ts. Nothing here
// touches React.

import { api } from '@/lib/http'

/** One account, exactly as the API returns it. */
export interface User {
  id: number
  name: string
  email: string
  role: 'user' | 'admin'
  is_active: boolean
  created_at: string
  updated_at: string
}

/** One page of the admin table. */
export interface UserPage {
  users: User[]
  total: number
  page: number
  per_page: number
  total_pages: number
}

/** The filters the admin table sends. `page` is 1-based. */
export interface ListUsersParams {
  search: string
  role: string
  page: number
}

/** Rows per page on the admin table. */
export const USERS_PER_PAGE = 10

/** Body for `POST /api/v1/users`. */
export interface CreateUserInput {
  name: string
  email: string
  password: string
  role: User['role']
  is_active: boolean
}

/** Body for `PUT /api/v1/users/:id`; omit `password` to keep the current one. */
export interface UpdateUserInput {
  name: string
  email: string
  role: User['role']
  is_active: boolean
  password?: string
}

export const usersApi = {
  list: (params: ListUsersParams) => api.get<UserPage>(`/api/v1/users?${listQuery(params)}`),

  /** The most recently created accounts, for the dashboard card. */
  recent: (limit = 5) => api.get<UserPage>(`/api/v1/users?per_page=${limit}`),

  create: (input: CreateUserInput) => api.post<User>('/api/v1/users', input),

  update: (id: number, input: UpdateUserInput) => api.put<User>(`/api/v1/users/${id}`, input),

  remove: (id: number) => api.delete(`/api/v1/users/${id}`),
}

/** Search params for the list endpoint; empty filters are omitted. */
function listQuery({ search, role, page }: ListUsersParams): string {
  const query = new URLSearchParams()
  if (search) query.set('search', search)
  if (role) query.set('role', role)
  query.set('page', String(page))
  query.set('per_page', String(USERS_PER_PAGE))
  return query.toString()
}
