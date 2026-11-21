// Authentication state for the SPA. The current user is a TanStack Query
// cache entry keyed on ['me']; login/logout mutate it. Protected routes
// gate on this query's states.
//
// A failed session check is not automatically a signed-out user: only a
// 401 means "no session". A 500 or a dropped connection is transient, so
// the query is left in its error state and the app offers a retry instead
// of signing the user out.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import type { User } from '@/features/users/api'
import { api, ApiError, setUnauthorizedHandler } from '@/lib/http'

interface AuthValue {
  /** The logged-in user, or null once the check has completed. */
  user: User | null
  /** True while the initial session check is in flight. */
  loading: boolean
  /**
   * True when the session check failed for a reason other than a 401
   * (server error, network). The session may still be valid, so callers
   * offer `retrySession` instead of treating the user as signed out.
   */
  sessionError: boolean
  /** Re-runs the session check. */
  retrySession: () => void
  login: (email: string, password: string) => Promise<User>
  register: (name: string, email: string, password: string) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

/**
 * Resolves the current session. A 401 is an answer — "not signed in" —
 * and resolves to null. Anything else (a 500, a dropped connection) is a
 * transient failure and is rethrown so the query reports it.
 */
async function fetchMe(): Promise<User | null> {
  try {
    const data = await api.get<{ user: User }>('/api/v1/me')
    return data.user
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null
    }
    throw err
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    staleTime: 5 * 60 * 1000,
    // A transient failure shows the retry state at once; the user decides
    // when to try again.
    retry: false,
  })

  const setUser = useCallback(
    (user: User | null) => {
      queryClient.setQueryData(['me'], user)
      if (user === null) {
        // Clear any user-scoped caches on logout.
        queryClient.removeQueries({ queryKey: ['users'] })
      }
    },
    [queryClient],
  )

  // Any authenticated request that comes back 401 means the session has
  // expired: drop the cached user (which also clears user-scoped data)
  // and go to the login page, rather than leaving a page that can never
  // load. `request` never reports the session probe itself, so a visitor
  // who was never signed in is not redirected from a public page.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      // Several in-flight requests can fail at once; only the first
      // should announce the expiry (the cached user is gone by then).
      const wasSignedIn = queryClient.getQueryData(['me']) != null
      setUser(null)
      if (wasSignedIn) {
        toast.error('Your session has expired. Please sign in again.')
      }
      navigate('/login', { replace: true })
    })
    return () => setUnauthorizedHandler(null)
  }, [navigate, queryClient, setUser])

  const login = async (email: string, password: string) => {
    const data = await api.post<{ user: User }>('/api/v1/auth/login', { email, password })
    setUser(data.user)
    return data.user
  }

  const register = async (name: string, email: string, password: string) => {
    const data = await api.post<{ user: User }>('/api/v1/auth/register', { name, email, password })
    setUser(data.user)
    return data.user
  }

  const logout = async () => {
    try {
      await api.post('/api/v1/auth/logout')
    } finally {
      setUser(null)
    }
  }

  const retrySession = useCallback(() => {
    void meQuery.refetch()
  }, [meQuery])

  return (
    <AuthContext.Provider
      value={{
        user: meQuery.data ?? null,
        loading: meQuery.isPending,
        // Only when the check never produced an answer: a 401 resolves
        // to null (an answer, not an error), and a failed *background*
        // refetch keeps the last user on screen rather than blanking the
        // app over a transient blip.
        sessionError: meQuery.isError && meQuery.data === undefined,
        retrySession,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

/** Access authentication state. Must be used inside AuthProvider. */
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
