# Changelog

All notable changes to this starter are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] — 2026-11-21

First tagged release.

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
- `/components` living style guide and `/patterns` mechanism demos.
- Three test layers: Go unit/integration, TypeScript typecheck,
  Playwright E2E (36 specs).
- Deployment: three-stage Dockerfile producing a `scratch` image,
  docker-compose with healthcheck, CI workflow.

### Changed

- Timestamps are scanned in UTC on PostgreSQL, so API responses do not
  depend on the host's time zone.
- Case-insensitive email uniqueness on PostgreSQL uses a unique index on
  `LOWER(email)` — no `citext` extension required.

### Fixed

- `docker-compose.yml` passes `VERSION` as a build arg and the
  Dockerfile declares it, so a container image reports its real version
  on `GET /healthz` instead of `dev`.
- `.env.example` showed `sslmode=required` for the Postgres DSN; the
  valid value is `sslmode=require`.

[Unreleased]: https://github.com/mrizkihidayat66/go-react-boilerplate/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mrizkihidayat66/go-react-boilerplate/releases/tag/v0.1.0
