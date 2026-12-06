# Changelog

All notable changes to this starter are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Density tokens now govern the primitives.** Table rows are 44px with
  12/16px cell padding, cards pad 24px, and controls are 44px — all read
  from the density block in `web/src/index.css`, so retuning density is
  one edit. The deferred "wire the primitives" note in
  `docs/Design-System.md` is gone.
- **Two design principles**: stale data must say so (text, never a colour
  alone) and destructive actions are visually distinct, not merely red.
- **New patterns**: `Panel` (loaded / stale / unavailable / loading),
  `Toolbar` + `ToolbarField` (the filter bar), `FormSection`,
  `HelpTooltip`, `FileField`, `PaneBar`, `ReauthDialog` (current
  password), and a dependency-free `Chart` (inline SVG).
- **`ConfirmDialog`** states what will change in a tinted consequence
  block and can require a typed phrase before the confirm button enables.
- **The sidebar has three states**: off-canvas drawer below 768px, a 72px
  icon rail at 768–1279px, and the full 240px column at 1280px and up.
  The rail is a toggle the operator leaves, and every link keeps its
  accessible name plus a tooltip.
- **Documentation**: icons (a fixed lucide vocabulary), content and
  microcopy rules, a definition-of-done checklist, and sections for
  tabs, panels, confirmation, re-authentication and charts.
- `e2e/design-system-refinements.spec.ts` covers the interactive
  patterns (8 specs; 57 total).

### Changed

- `Alert` is the notice pattern; no second `Notice` component was added.
  A notice is a block in the flow, a toast reports a request — that is
  the distinction the system keeps.

## [0.1.0] — 2026-11-21

First release. The starter, the design system, and the fixes from a
security and correctness audit of the codebase.

### Added

- Go backend: chi router, GORM, SQLite (pure Go, no CGO), structured
  logging with request IDs, embedded SQL migrations, graceful shutdown.
- PostgreSQL support: the driver (pgx) is compiled into the binary, so
  `DB_DRIVER=postgres` with `DATABASE_URL` switches dialect with no
  rebuild, using per-dialect migrations under
  `internal/database/migrations/{sqlite,postgres}/`.
- `TestPostgresIntegration`, gated on `POSTGRES_TEST_DSN`, which runs the
  real migrations and the users/sessions services against a real server.
- Docker Compose example for PostgreSQL in `docs/deployment.md`.
- Authentication and authorization: DB-backed sessions (hashed tokens,
  rolling expiry, revocation), login/register/logout, change-password
  with global sign-out, `user`/`admin` roles, last-admin and
  self-lockout guards.
- User CRUD through React → API → service → SQLite, with search,
  role filter, pagination and validation.
- Security defaults: bcrypt, CSRF double-submit (HMAC), per-IP rate
  limiting with proxy-aware client IP resolution, security headers and
  CSP, request body limits, strict JSON decoding.
- React SPA: Vite, TypeScript, Tailwind CSS 4, TanStack Query,
  react-hook-form + zod, shadcn-style primitives, dark mode.
- **Design system**: a full token layer in `web/src/index.css` (brand in
  three roles, surfaces, text, borders, status triples, elevation,
  radius, density, motion), specified by `docs/Design-System.md`. Brand
  values live in one commented block — the single place a derived
  project edits to re-theme.
- **UI separated from wiring**: `design-system/{primitives,patterns,shell}`
  and `features/users/` as the reference feature module
  (`api.ts` · `queries.ts` · `schemas.ts` · `components/` · a thin page).
- **Utility guard**: `npm run check:utilities` fails when a Tailwind
  class in `web/src` emits no CSS, or when a `var(--x)` it uses is never
  defined — the two ways a token silently does nothing.
- `/components` living style guide and `/patterns` mechanism demos.
- Three test layers: Go unit/integration, TypeScript typecheck,
  Playwright E2E (49 specs).
- Deployment: three-stage Dockerfile producing a distroless image that
  runs as non-root and ships a CA bundle, docker-compose with
  healthcheck, CI workflow.

### Changed

- **Dark mode follows the app, not the OS.** `dark:` is bound to the
  `.dark` class, so the in-app toggle controls it; before, it tracked
  `prefers-color-scheme` and the two could disagree.
- **`prefers-reduced-motion` is honoured** app-wide.
- Timestamps are scanned in UTC on PostgreSQL, so API responses do not
  depend on the host's time zone.
- Case-insensitive email uniqueness on PostgreSQL uses a unique index on
  `LOWER(email)` — no `citext` extension required.
- The runtime image moved from `scratch` to `distroless/static`, which
  makes `sslmode=verify-full` possible; `sslmode=require` no longer
  recommended for remote servers because it does not authenticate them.
- Session expiry is genuinely rolling: the cookie is re-issued alongside
  the server-side deadline.
- Boot migrations take a database lock, so several replicas can start at
  once without racing.
- The SPA must be same-origin: `CORS_ORIGINS` now makes the server
  refuse to start rather than produce a deployment where every
  authenticated request fails.
- zod 4.6.7 (fixes GHSA-mrhx-c7xc-m3w5).

### Fixed

Security and correctness defects found by an audit of the starter, all
reproduced before being fixed:

- **Deleting the last active admin was not blocked.** The guard was dead
  code, and its test passed for the wrong reason (it tripped the
  self-delete branch). The check now runs in a transaction under a table
  lock, so two admins deleting each other cannot both succeed.
- **An admin-forced password reset did not revoke the user's sessions**,
  so a stolen session survived it. The hash and the session deletion now
  share one transaction.
- A password over 72 **bytes** but under 72 runes (e.g. accented
  characters) passed validation and then returned 500 from bcrypt. It is
  now a 422.
- Validation errors used Go field names (`newpassword`), which matched no
  form field, so the user saw nothing. They now carry the JSON names.
- Whitespace-only names passed `min=2` and were stored empty.
- Two concurrent registrations on a fresh deployment could both become
  admin; the bootstrap rule is now atomic.
- An out-of-range `page` overflowed the offset, and GORM then dropped
  `OFFSET` and returned page 1 instead of an empty page.
- A bare IPv6 entry in `TRUSTED_PROXIES` was parsed as `/32`, trusting a
  huge range; it is now `/128`.
- The rate limiter scanned its whole map per request past 10 000 IPs, and
  left the password-change endpoint — the current-password guessing
  surface — unlimited.
- `docker-compose.yml` passes `VERSION` as a build arg and the
  Dockerfile declares it, so a container image reports its real version
  on `GET /healthz` instead of `dev`.
- `.env.example` showed `sslmode=required` for the Postgres DSN; the
  valid value is `sslmode=require`.

[Unreleased]: https://github.com/mrizkihidayat66/go-react-boilerplate/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mrizkihidayat66/go-react-boilerplate/releases/tag/v0.1.0
