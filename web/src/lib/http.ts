// Pure transport for the Go backend. Nothing here knows what a user is:
// it attaches the CSRF token on mutations, parses JSON, and normalizes
// failures into ApiError. Domain modules (and, later, a feature's api.ts)
// build their typed functions on top of `api`.

/** Field-level validation errors returned as 422 by the backend. */
export type FieldErrors = Record<string, string[]>

/** Normalized API error with status code and optional field errors. */
export class ApiError extends Error {
  status: number
  fieldErrors?: FieldErrors

  constructor(status: number, message: string, fieldErrors?: FieldErrors) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }

  /** Whether the error is a validation failure with field details. */
  get isValidation(): boolean {
    return this.status === 422 && this.fieldErrors !== undefined
  }
}

/** Reaction to a 401 from an endpoint that requires a session. */
type UnauthorizedHandler = () => void

let unauthorizedHandler: UnauthorizedHandler | null = null

/**
 * Registers the app-wide reaction to an expired session. The auth
 * provider installs it; `null` unregisters. It runs when an
 * authenticated request comes back 401, so the app can clear the cached
 * user and return to `/login` instead of rendering a page that will
 * never load.
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

/**
 * Requests whose 401 is already an answer the caller handles: the auth
 * endpoints (bad credentials) and the session probe itself (no session).
 * Firing the global handler for those would sign out — and redirect — a
 * visitor who was never signed in.
 */
function handlesOwn401(path: string): boolean {
  return path.startsWith('/api/v1/auth/') || path === '/api/v1/me'
}

/** Reads a non-httpOnly cookie by name. */
export function readCookie(name: string): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(name + '='))
  return match ? match.substring(name.length + 1) : null
}

/**
 * One request. Adds the CSRF header on mutations (double-submit cookie),
 * returns `undefined` for 204, and throws `ApiError` for any non-2xx.
 */
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  // Mutations echo the csrf_token cookie (double-submit CSRF).
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = readCookie('csrf_token')
    if (csrf) headers['X-CSRF-Token'] = csrf
  }

  let resp: Response
  try {
    resp = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Network error. Is the server running?')
  }

  if (resp.status === 204) {
    return undefined as T
  }

  let payload: Record<string, unknown> = {}
  try {
    payload = (await resp.json()) as Record<string, unknown>
  } catch {
    // Non-JSON response (e.g. plain 500 from a proxy).
  }

  if (!resp.ok) {
    const message =
      typeof payload.message === 'string' ? payload.message : `Request failed (${resp.status}).`
    const fieldErrors = payload.errors as FieldErrors | undefined
    // A 401 on anything but the credential endpoints means the session
    // is gone: tell the app so it can return to the login page.
    if (resp.status === 401 && !handlesOwn401(path)) {
      unauthorizedHandler?.()
    }
    throw new ApiError(resp.status, message, fieldErrors)
  }

  return payload as T
}

/** Method shortcuts over `request`. */
export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
}
