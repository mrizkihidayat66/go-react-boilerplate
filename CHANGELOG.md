# Changelog

All notable changes to this starter are recorded here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- PostgreSQL support: `DB_DRIVER=postgres` with `DATABASE_URL` is a
  real, tested driver path instead of a documented manual edit.

## [0.1.0] — 2026-11-21

First tagged release: the starter as it has been used since October.

### Added

- Go backend: chi router, GORM, SQLite (pure Go, no CGO), structured
  logging with request IDs, embedded SQL migrations, graceful shutdown.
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

### Fixed

- `docker-compose.yml` passes `VERSION` as a build arg and the
  Dockerfile declares it, so a container image reports its real version
  on `GET /healthz` instead of `dev`.
- `.env.example` showed `sslmode=required` for the Postgres DSN; the
  valid value is `sslmode=require`.

[Unreleased]: https://github.com/mrizkihidayat66/go-react-boilerplate/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mrizkihidayat66/go-react-boilerplate/releases/tag/v0.1.0
