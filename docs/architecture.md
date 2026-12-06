# Architecture

This document explains how the starter is put together, why each
decision was made, and — for readers arriving from Laravel or Node —
how the Go way differs from what you know.

## The shape

```
cmd/
  server/main.go          entrypoint: config → db → services → router
internal/
  config/                 env-based configuration (+ .env for dev)
  logging/                slog setup, request-scoped loggers
  database/
    database.go           GORM connection + migration runner
    migrations/sqlite/    versioned SQL, embedded in the binary
    migrations/postgres/  same versions, Postgres DDL
  models/                 GORM entities (User, Session)
  services/               business logic + domain errors
  httpapi/                chi router, middleware, JSON handlers, DTOs
  webui/                  embedded SPA (go:embed of dist/)
  testutil/               shared test helpers
web/                      React SPA (Vite, TS, Tailwind)
e2e/                      Playwright specs
scripts/                  dev/test helpers
```

`internal/` is a Go convention: packages there cannot be imported by
other modules. Everything that is "your app" lives in it.

## Request flow

```
browser → middleware chain → handler → service → GORM → SQLite | PostgreSQL
                (chi)      (httpapi)  (services)
```

1. **Middleware** authenticates the session, verifies CSRF on
   mutations, rate-limits auth endpoints, sets security headers and
   logs the request with an ID.
2. **Handlers** are thin: decode JSON into request DTOs, run struct-tag
   validation, call a service method, write the response DTO.
3. **Services** own the rules. They return *domain errors*
   (`ErrNotFound`, `ErrEmailTaken`, `ValidationError{...}`) instead of
   HTTP codes — one place (`httpapi.MapError`) translates them to
   status codes.
4. **GORM** maps entities to tables. The schema is created by SQL
   migrations, *not* by AutoMigrate — see below.

### Why this layering (and not a framework)

Go's standard library already gives you the HTTP server; chi only adds
routing ergonomics. There is no service container, no reflection
magic, no lifecycle. Dependencies are plain struct fields set in
`main.go`. This is more verbose than Laravel but has no hidden
behavior — every request's path is visible in the code.

Coming from Laravel, read it as:

| Laravel | here |
|---|---|
| routes/web.php | `internal/httpapi/router.go` |
| Controller | `internal/httpapi/handlers_*.go` |
| Form Request | request DTO + `validate:"..."` tags |
| Service/Action class | `internal/services` |
| Eloquent model | `internal/models` (GORM) |
| migrations/ | `internal/database/migrations` (plain SQL) |
| middleware | `internal/httpapi/middleware.go` |
| config/*.php | environment variables (`internal/config`) |

## Key decisions

### Database: SQLite by default, PostgreSQL supported

SQLite (via the pure-Go `glebarez/sqlite` driver — no CGO, so the
binary cross-compiles and the Docker image is `scratch`) is enough for
a very large class of apps. WAL mode + busy_timeout + a small write
pool handle typical web concurrency.

PostgreSQL is a first-class second dialect, not a porting exercise:
set `DB_DRIVER=postgres` and `DATABASE_URL`, and the same binary opens
pgx, applies the Postgres migrations, and runs everything else
unchanged. See
[deployment.md](deployment.md#postgresql).

**The portability boundary is the migration files.** Services only use
GORM APIs and dialect-neutral SQL (`LOWER(email) LIKE ?`, plain
`WHERE`/`ORDER BY`), so nothing above the database layer knows which
dialect is in use. What *does* differ is DDL, so migrations are kept in
two directories — `internal/database/migrations/sqlite/` and
`.../postgres/` — with the same version numbers. `Migrate()` picks the
set from the open connection's dialect (`db.Dialector.Name()`). Two
short files you can read in a minute beat one file of conditionals;
add a new migration to both directories or neither.

Two behaviours are deliberately aligned across dialects:

- **Timestamps are UTC.** GORM's `NowFunc` writes UTC, and the Postgres
  connection registers a `timestamptz` codec that scans in UTC, so API
  responses carry the same instant and the same `Z` offset on both.
- **Email uniqueness is case-insensitive.** SQLite gets it from
  `COLLATE NOCASE`; Postgres from a unique index on `LOWER(email)` — no
  `citext` extension required. The service layer also lowercases emails,
  so this is the database-level backstop rather than the only guard.

Why plain-SQL migrations instead of GORM AutoMigrate: AutoMigrate is
convenient but lossy — it never drops columns, changes types only
loosely, and its output is invisible. A starter meant to live for
years needs reviewable, versioned schema changes. The runner reads the
dialect's `*.up.sql` files in order, applies the whole run inside one
transaction together with its `schema_migrations` rows, and records the
version. Down files are kept as documentation for manual rollback.

That transaction holds a database-level lock, because a rolling restart
means several replicas migrate at the same moment. Without one, each
replica reads the same version and all but one fail on a duplicate
`CREATE TABLE`, aborting startup. PostgreSQL uses
`pg_advisory_xact_lock` (transaction-scoped, so it cannot be leaked on
an error path); SQLite uses `BEGIN IMMEDIATE`, set as `_txlock=immediate`
in the DSN. The loser waits, then sees the work already done.

### Auth: DB-backed sessions, not JWT

The session is a random 256-bit token in an httpOnly, SameSite=Lax
cookie. The database stores only its SHA-256 hash, with an expiry and
rolling renewal: `Resolve` pushes the deadline forward on activity, and
the auth middleware re-issues the browser's cookie to the same deadline
on every authenticated request. Both halves are needed — a server-side
deadline alone still lets the browser discard the cookie on its original
schedule, which logs out a continuously active user. Why not JWT:

- **Revocation**: logging out, disabling a user, or changing a password
  takes effect immediately. With JWT you need a denylist — at which
  point you have built sessions with extra steps. A password change and
  an administrator-forced password reset both delete every session of
  the affected user in the same transaction as the new hash, so a stolen
  session does not outlive either.
- **No token choreography**: no refresh tokens, no clock skew, no
  signing-key rotation story.
- **You always have a database** in this architecture anyway.

The tradeoff — a DB lookup per authenticated request — is negligible
next to everything else a request does. If you later need
machine-to-machine or mobile auth, add a separate token endpoint
rather than bending the session system.

CSRF: mutations must echo the `csrf_token` cookie (an HMAC of the
session token under `SESSION_SECRET`) in the `X-CSRF-Token` header.
Cross-site attackers can make a browser *send* cookies but never
*read* them, which is what the check relies on. The SPA does this
automatically (`web/src/lib/http.ts`).

Pre-auth endpoints (login, register) cannot rely on that, so they are
protected by the JSON-only contract instead: `decodeJSON` requires
`Content-Type: application/json` unconditionally and rejects unknown
fields. A cross-origin form cannot produce that content type, and the
one a `fetch` would produce triggers a preflight the attacker's page
cannot pass.

The SPA and the API share an origin by design. The cookie is
`SameSite=Lax` and the SPA sends `credentials: 'same-origin'`, so a
cross-origin SPA would never attach the session — login would appear to
succeed and every later request would be a 401. There is no CORS
middleware, and the server refuses to start if `CORS_ORIGINS` is set.

### The first user becomes admin

Fresh deployments need an administrator without a seed command. The
service layer promotes user #1 to `admin` at creation time. If you
dislike this, delete the rule and add an invite/CLI flow — the guards
(last-admin protection, self-lockout) live in one place.

Two rules that look like plain reads but are not, and how they are made
safe:

- **First user becomes admin** (`UserService.Create`). A `Count` followed
  by an `INSERT` lets two concurrent registrations on a fresh deployment
  both see zero users and both become admin. The count and the insert run
  in one transaction; a registration that sees an empty table takes a
  write lock on `users` and re-counts before inserting, so exactly one
  wins. Existing deployments (the normal case) take the plain insert
  path.
- **The last active admin cannot be demoted, deactivated or deleted**
  (`UserService.Update`/`Delete`). This is a count plus a write too. It
  runs in one transaction under the same write lock, so two admins
  deleting each other cannot both pass the count and leave the system
  with no administrator. The lock is dialect-specific (`LOCK TABLE …
  IN SHARE ROW EXCLUSIVE MODE` on PostgreSQL, a no-op `UPDATE` that
  takes SQLite's write lock) and lives in `lockUsers`.

Self-deletion and self-deactivation are refused before either rule runs,
so a 422 for "you cannot delete your own account" does not mean the
last-admin rule was checked. Tests that cover the last-admin rule must
use an actor different from the target for that reason.

### Validation: tags on DTOs, errors by shape

Request structs carry `validate:"required,email"` tags
(go-playground/validator). Failures are converted to
`{"message": "...", "errors": {"email": ["..."]}}` with a 422. The
frontend mirrors the rules with zod for instant feedback. The two rule
sets are hand-synced — there is no schema-sharing magic; keep the
messages aligned when you change one.

Three details the error shape depends on:

- **Keys are JSON names, not Go names.** `NewValidator` installs a
  tag-name function that reads each field's `json` tag, so a 422 for
  `changePasswordRequest` is keyed `new_password` (what the client sent,
  and what the form maps back onto its input) rather than `newpassword`.
  Service-level errors use the same keys by hand.
- **Password length is limited in bytes.** `max=72` counts runes, but
  bcrypt refuses inputs over 72 *bytes*; 40 accented characters are 40
  runes and 80 bytes, so they passed validation and then failed inside
  bcrypt as a 500. Password fields use a custom `maxbytes=72` tag, and
  `services.ValidatePasswordLength` re-checks at the service layer so a
  caller that skips the HTTP validator still gets a 422.
- **Names are validated after trimming.** The validator sees the raw
  string, so `"  "` satisfies `min=2` and would be stored as an empty
  name. The service trims first and applies the length rule to the
  trimmed value.

Pagination (`?page=`, `?per_page=`) is clamped in `UserService.List`:
`per_page` to `[1, 100]` (default 20) and `page` to at most 1,000,000.
The offset is `(page-1)*per_page`, and an unbounded page overflows to a
negative offset — which GORM drops entirely, silently returning page 1
for a request that should return nothing.

### Frontend structure

The frontend separates **UI** from **wiring**. UI is code that renders
the same thing for any app: primitives, patterns and shells. Wiring is
code that knows this app: queries, mutations, form state, routes.

```
web/src/
  main.tsx                    router + providers, protected routes
  auth/auth-context.tsx       session state as a TanStack Query entry
  design-system/
    primitives/               one component, one job (45 files)
    patterns/                 fixed compositions of primitives
    shell/                    AppShell, AuthShell, ErrorBoundary
  features/
    users/                    the reference feature — see below
      api.ts                  typed endpoint calls; the only wire-format code
      queries.ts              query keys, hooks, invalidation, error toasts
      schemas.ts              zod form contract + mode-aware resolver
      components/             UserFormDialog, UserColumns
      UsersPage.tsx           the route's page: UI state + composition
  pages/                      simple routes that own nothing else
  lib/
    http.ts                   transport: request(), ApiError, FieldErrors
    utils.ts                  cn(), formatDate()
    use-theme.ts              .dark class on <html>
    use-document-title.ts     per-route <title>
```

**A feature folder is the unit of wiring.** Everything that knows about
"users" as a domain lives under `features/users/`, split by
responsibility:

| File | Holds | Must not hold |
|---|---|---|
| `api.ts` | the response types, request bodies, URL and search-param building, one function per endpoint | React, TanStack Query |
| `queries.ts` | the query-key factory, `useUsersQuery` / `useCreateUser` / `useUpdateUser` / `useDeleteUser`, all invalidation, all `ApiError` → toast mapping | JSX, form state |
| `schemas.ts` | the zod schema, its inferred type, the mode-aware resolver | React, fetch |
| `components/` | presentational pieces — props in, callbacks out | `useQuery`, routes |
| `UsersPage.tsx` | UI state (filters, debounced search, which dialog is open) and composition of the patterns | fetching, error shapes |

The page never imports `lib/http.ts`, never names a query key and never
inspects an `ApiError`; it calls hooks and renders. A component never
fetches; it takes data and callbacks. That split is what makes the
folder copyable — replace the endpoint paths and the domain words and
the shape still holds.

`web/src/pages/` is now only for routes that own nothing but their own
state: `dashboard`, `profile`, `login`, `register`, `not-found`, and the
`components` / `patterns` showcases.

**Primitives vs patterns.** A primitive is a single component with a
single job and no app knowledge — `Button`, `Table`, `Dialog`. A
pattern is a fixed composition that repeats across pages — `PageHeader`,
`DataTable` (the page-level one), `PaginationBar`, `StatTile`,
`FormField`, `ConfirmDialog`, `StatusPill`. Neither layer fetches: a
page passes state in and takes callbacks out.

The full inventory and the patterns' contracts live in
[components.md](components.md) — that file, not this one, is the
reference for what UI building blocks exist and how to add one. The
tokens behind them are the contract in
[Design-System.md](Design-System.md).

**`lib/http.ts` vs a feature's `api.ts`.** `http.ts` is pure transport: a
fetch wrapper, cookie-based CSRF, and `ApiError` with `.fieldErrors`. It
knows nothing about users. Response shapes are data, not transport, so
they belong to the domain that owns them — `User` and `UserPage` live in
`features/users/api.ts`. Code outside the feature that needs the type
(the auth context, for instance) imports it from there; nothing
re-exports a second copy.

The error boundary lives in `design-system/shell/` because it is
app-level UI: it renders a full-page recovery screen built from the
same tokens as the rest of the shell, and it is mounted once in
`main.tsx` around the providers. `lib/` is for code with no UI; a
component that renders a page does not belong there.

Conventions:

- **All server state through TanStack Query.** `['me']` is the session;
  `['users', params]` is the admin table. Mutations invalidate by key
  prefix.
- **Forms with react-hook-form + zod**, server field errors mapped
  back onto inputs (`form.setError`), so client and server errors land
  in the same place.
- **Transport and types are separate files.** `lib/http.ts` is the
  fetch wrapper, cookie-based CSRF and `ApiError` with `.fieldErrors`;
  a feature's `api.ts` holds the response shapes and one typed call per
  endpoint. Adding an endpoint = a function in `api.ts` plus a hook in
  `queries.ts` — nothing else changes.
- **Dark mode via a `.dark` class** on `<html>`: `public/theme-init.js`
  applies the persisted/system choice before first paint (external
  file, so the production CSP allows it); `lib/use-theme.ts` keeps
  React in sync and drives the header toggle.
- **The showcase page** (`pages/components.tsx`, route `/components`)
  renders every UI primitive with its variants and states — including
  the data table (sorting, filtering, row selection, bulk actions,
  column visibility, pagination). When you restyle the design system,
  it is your immediate visual reference — and its E2E spec guards the
  interactive primitives every page uses. The component inventory is
  catalogued in [components.md](components.md).
- **Resilience**: an `ErrorBoundary` wraps the app so render bugs show
  a recovery screen instead of a white page; unknown URLs render a
  404 page; the heavy feature pages are code-split (lazy routes) so the
  initial payload stays the login/dashboard essentials.

### Development workflow

Two processes: `npm run dev:go` (API on :8080) and `npm run dev:web`
(Vite on :5173 proxying `/api`). You get instant SPA hot-reload and a
fast Go rebuild loop, sharing cookies because Vite proxies same-origin.

Production collapses this: `vite build` writes into
`internal/webui/dist`, `go build` embeds it (`go:embed`), and one
binary serves everything — including SPA fallback routes for deep
links.

The Go side has a lint gate: `golangci-lint run ./...`, configured in
`.golangci.yml`. CI runs it alongside `gofmt` and `go vet`, so run it
before opening a change; it is expected to report zero issues.

### What was deliberately left out

- **No service container / DI framework** — constructor injection in
  main.go is 20 lines and 100% explicit.
- **No ORM events/hooks** — GORM hooks exist, but business rules live
  in services where they are testable without a database.
- **No microservice anything** — one process. Extract later if a real
  need appears.
- **No CSS-in-JS or component library lock-in** — the UI primitives
  are local copies you own; restyle freely.

## Extending: adding a feature

Say you add `projects`. The path, end to end:

1. `internal/database/migrations/0002_create_projects.up.sql` — the
   table. Restarts apply it automatically.
2. `internal/models/models.go` — the `Project` entity.
3. `internal/services/projects.go` — queries + rules + domain errors.
4. `internal/httpapi/handlers_projects.go` — DTOs + handlers; register
   routes in `router.go`.
5. `web/src/features/projects/api.ts` — response types and one typed
   call per endpoint. `lib/http.ts` already gives you `api.get` /
   `post` / `put` / `delete`; build the URLs and search params here.
6. `web/src/features/projects/queries.ts` — a query-key factory, one
   `useQuery` per read and one `useMutation` per write, with every
   invalidation and error toast. Components import these, never `api.ts`.
7. `web/src/features/projects/schemas.ts` — the zod form contract, if
   the feature has a form.
8. `web/src/features/projects/components/` — the presentational pieces
   (form dialog, table or columns). Props in, callbacks out, no queries.
9. `web/src/features/projects/ProjectsPage.tsx` — UI state plus
   composition of `PageHeader` / `DataTable` / `PaginationBar` and the
   dialogs. Keep it to wiring; it should read in a minute.
10. Add the route in `main.tsx` (lazy-load it if it is heavy), then
    tests: service test (hermetic in-memory DB), router test if the
    HTTP shape is interesting, E2E for the user journey.

`web/src/features/users/` is the reference implementation of every one
of those steps — copy its structure, then swap the domain. Do not copy
its behaviour blindly: the self-lockout guards and the last-admin error
handling are specific to users.

## Dependency notes

`go.mod` pins exact versions and `go.sum` is authoritative. Both GORM
drivers (`glebarez/sqlite` and `gorm.io/driver/postgres`) are compiled
in, so switching dialects needs no build changes. When you have network
access, `go get -u ./... && go mod tidy` will modernize them, and
`npm update` the frontend.

Adding a dependency to this build: run `go get <module>` (the module
cache under `~/go/pkg/mod` is the source of truth offline), then
`go mod tidy`. Do not hand-edit `go.sum`.
