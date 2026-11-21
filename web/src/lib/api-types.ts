// API response shapes shared across pages, kept free of transport logic.
//
// These live here rather than in a feature folder because Phase 4 will
// create `features/users/` and own `User` and `UserPage` there; until then
// both the auth context and the dashboard need them, so a single neutral
// module avoids importing a feature from infrastructure. When the feature
// lands, move these two interfaces into `features/users/api.ts` and let
// that module re-export them from here during the transition.

export interface User {
  id: number
  name: string
  email: string
  role: 'user' | 'admin'
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface UserPage {
  users: User[]
  total: number
  page: number
  per_page: number
  total_pages: number
}
