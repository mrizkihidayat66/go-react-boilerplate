# Deployment

Production is a single binary plus a database (an SQLite file or a
PostgreSQL server) plus environment variables. This page covers running
it, Docker, PostgreSQL, and reverse proxies.

## The binary

```bash
npm run build          # or: cd web && npm run build && go build -o bin/server ./cmd/server
APP_ENV=production \
SESSION_SECRET=$(openssl rand -hex 32) \
DB_PATH=/var/lib/app/app.db \
./bin/server
```

The binary:

- serves the API under `/api/v1` and the SPA on every other path
  (with client-routing fallback),
- applies pending migrations on boot (`DB_AUTO_MIGRATE=false` to
  disable),
- exits gracefully on SIGINT/SIGTERM (10s drain),
- answers `GET /healthz` for liveness and `-healthcheck` (the binary
  self-probing the port) for containers without curl.

### Environment

See [.env.example](../.env.example) for the full list. The only
required production values:

| Variable | Notes |
|---|---|
| `APP_ENV=production` | enables HSTS, secure cookies |
| `SESSION_SECRET` | ≥ 32 random chars; signs CSRF tokens |

Set `BASE_URL` to the public origin when running behind a proxy. For
PostgreSQL, also set `DB_DRIVER=postgres` and `DATABASE_URL` — see
[PostgreSQL](#postgresql) below.

## Docker

```bash
docker compose up -d --build
```

[docker-compose.yml](../docker-compose.yml) builds the three-stage
[Dockerfile](../Dockerfile) (node build → go build → distroless
runtime), mounts a volume for `/data`, and wires the healthcheck. The
image contains one static binary — no OS, no shell, ~35 MB.

The container runs as the unprivileged `nonroot` user (uid 65532), not
as root. The image creates `/data` with that ownership, so a fresh
named volume inherits it and SQLite can write `app.db`. If you bind-mount
a **host directory** instead, create it with the same owner:

```bash
mkdir -p ./data && sudo chown 65532:65532 ./data
```

Cross-compile locally without Docker (no CGO required):

```bash
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o bin/server-linux ./cmd/server
```

## PostgreSQL

SQLite suits most single-node deployments. Move to PostgreSQL when you
need more than one app instance, a managed database with point-in-time
backups, or heavier concurrent writes. The Postgres driver is compiled
into the binary — nothing to install or rebuild.

Point the environment at the server:

```bash
DB_DRIVER=postgres
DATABASE_URL='postgres://user:pass@host:5432/app?sslmode=verify-full&sslrootcert=system'
```

That is the whole change. On boot the binary connects with pgx, applies
`internal/database/migrations/postgres/`, and serves exactly as it does
on SQLite. A few details worth knowing:

- **DSN**: a libpq connection URL (shown above) or a keyword string
  (`host=... user=... dbname=... sslmode=verify-full sslrootcert=system`).
- **TLS**: use `sslmode=verify-full&sslrootcert=system` for any server
  across a network — see [TLS](#tls) below for why `require` is not
  enough.
- **Pool sizing**: `DB_MAX_OPEN` / `DB_MAX_IDLE` default to 5, which is
  sized for SQLite's single writer. A Postgres deployment usually wants
  more — e.g. `DB_MAX_OPEN=20`, `DB_MAX_IDLE=10` — kept below the
  server's `max_connections` divided by the number of app instances.
- **No extensions required.** Case-insensitive email uniqueness uses a
  unique index on `LOWER(email)`, not `citext`, so a stock PostgreSQL
  works. (If you prefer `citext`, change the column type and the index
  in `migrations/postgres/0001_create_users.up.sql` — but only before
  the first deploy; it is a schema change afterwards.)
- **Timestamps are UTC** on both dialects, so API output does not
  depend on the host's time zone.
- **Backups** are the database server's job (`pg_dump` or your
  provider's snapshots). The [Backups](#backups) section below applies
  to SQLite only.

A local server for development or a smoke test:

```bash
docker run -d --name grb-pg -p 5432:5432 \
  -e POSTGRES_USER=app -e POSTGRES_PASSWORD=app -e POSTGRES_DB=app postgres:17
```

```bash
DB_DRIVER=postgres \
DATABASE_URL='postgres://app:app@127.0.0.1:5432/app?sslmode=disable' \
./bin/server
```

`sslmode=disable` is fine for a container on your own machine; never
for a remote server.

### TLS

PostgreSQL's `sslmode` values are not equally strong, and the usual
recommendation (`require`) is the weak one:

| `sslmode` | Encrypted | Server authenticated |
|---|---|---|
| `disable` | no | no |
| `require` | yes | **no** |
| `verify-ca` | yes | yes, against a CA you supply |
| `verify-full` | yes | yes, CA **and** hostname |

`require` encrypts the connection but accepts any certificate, so it
does not stop an attacker who can intercept traffic — they present their
own certificate and read everything. Use `verify-full` for any server
you do not reach over a private network.

For `verify-full` the client needs a root store. The runtime image
(distroless, see [Docker](#docker)) ships the standard CA bundle, and
`sslrootcert=system` tells pgx to use it:

```bash
DATABASE_URL='postgres://user:pass@db.example.com:5432/app?sslmode=verify-full&sslrootcert=system'
```

Two caveats worth knowing:

- **Managed databases usually use a private CA** (RDS, Cloud SQL,
  Azure). Download the provider's CA certificate and pass its path —
  `sslrootcert=/certs/rds-ca.pem` — with the file mounted into the
  container. `sslrootcert=system` only knows public roots.
- **`verify-full` checks the hostname**, so the host in `DATABASE_URL`
  must match the certificate. Connecting through an IP address or a
  load-balancer alias usually fails verification; use the DNS name the
  certificate was issued for.

If you build your own runtime image from `scratch`, copy the bundle in
(`COPY --from=build /etc/ssl/certs/ca-certificates.crt
/etc/ssl/certs/ca-certificates.crt`); without it `verify-full` and
`sslrootcert=system` cannot work at all.

### Docker Compose with PostgreSQL

The default [docker-compose.yml](../docker-compose.yml) runs the app on
SQLite with a named volume. To run it on PostgreSQL instead, put the
Postgres pieces in a second file — say `docker-compose.pg.yml` — and
apply both. Compose merges the second into the first, so the app keeps
its existing environment and healthcheck:

```bash
POSTGRES_PASSWORD=$(openssl rand -hex 24) \
  docker compose -f docker-compose.yml -f docker-compose.pg.yml up -d --build
```

```yaml
# docker-compose.pg.yml
services:
  app:
    environment:
      DB_DRIVER: postgres
      DATABASE_URL: "postgres://app:${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}@db:5432/app?sslmode=disable"
    depends_on:
      db:
        condition: service_healthy

  db:
    image: postgres:17
    environment:
      POSTGRES_USER: app
      POSTGRES_DB: app
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}
    volumes:
      - pg-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d app"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

volumes:
  app-data:
  pg-data:
```

The `app-data` volume stays declared (the base file still mounts it)
but is no longer where the data lives; the database is in `pg-data`.
`sslmode=disable` is acceptable here only because the connection never
leaves the Compose network: publish no `ports:` on `db`, and keep the
password in `.env`, not in the file. Check the merged result before
starting it with `docker compose -f docker-compose.yml -f
docker-compose.pg.yml config`.

### Testing against PostgreSQL

The Postgres path has a real integration test that runs the actual
migrations and the users/sessions services. It is skipped unless
`POSTGRES_TEST_DSN` is set, so `go test ./...` stays hermetic:

```bash
POSTGRES_TEST_DSN='postgres://app:app@127.0.0.1:5432/app?sslmode=disable' \
  go test ./internal/database -run TestPostgresIntegration -v
```

The test creates and drops its own schema, so it can point at a shared
development database without disturbing other tables. Wire it into CI
by setting that variable from a Postgres service container.

## Reverse proxy (nginx)

The app expects to be the only thing on the origin. A minimal nginx:

```nginx
server {
    listen 443 ssl;
    server_name app.example.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

The rate limiter determines the client IP from `X-Forwarded-For` only
when the direct peer is listed in `TRUSTED_PROXIES` (comma-separated
CIDRs or IPs; default: nothing is trusted). When configured, the
header is walked from the right and the first untrusted entry wins —
so a client cannot gain an unlimited rate-limit budget by sending a
fake header past your proxy. Always set `TRUSTED_PROXIES=127.0.0.1/32`
(or your LB's range) when deploying behind a proxy, and never when
exposed directly.

A bare IP is treated as a single host: `/32` for IPv4 and `/128` for
IPv6, so `TRUSTED_PROXIES=::1` trusts exactly `::1` rather than an
entire IPv6 range.

The limiter also covers `PUT /api/v1/me/password`, which verifies the
current password and is therefore a guessing surface. Its memory is
bounded and expired entries are dropped in amortised constant time, so
an attacker rotating source addresses cannot turn request handling into
a full-table scan or grow the map without limit.

## Hosting the SPA

The SPA must be served from **the same origin** as the API. That is the
default in every supported setup — the SPA is embedded in the binary, and
the Vite dev server proxies `/api` to the Go process — so there is
nothing to configure.

A separate origin is not supported, and the server refuses to start if
`CORS_ORIGINS` is set. The reason is the session: the cookie is
`SameSite=Lax`, and the SPA sends `credentials: 'same-origin'`. A
browser on another origin therefore never attaches the cookie. Login
would appear to succeed (the response sets the cookie) and every later
request would be a 401. The old CORS middleware reflected the origin and
allowed credentials, which made that broken deployment look configured.

If you need to split them, serve both through one origin instead — the
usual shapes:

- a reverse proxy that routes `/api` to the Go binary and everything
  else to the static SPA host (the simplest option, and what the
  [reverse proxy](#reverse-proxy-nginx) section above already does);
- a CDN in front of both, with `/api` passed through to the binary.

Serving the SPA from a different hostname and calling the API across
origins would need the cookie to become `SameSite=None; Secure`, the SPA
to send `credentials: 'include'`, and the API to send CORS headers —
three coordinated changes across the server and `web/src/lib/http.ts`.
That is deliberately out of scope: one origin, no CORS.

## Backups

With SQLite everything lives in one directory: back up `DB_PATH` (and
its `-wal` / `-shm` siblings). Use SQLite's online backup (`sqlite3
app.db ".backup backup.db"`) or stop the container during the copy; a raw
copy of a WAL database mid-write can be inconsistent.

With PostgreSQL, use `pg_dump` (or your provider's snapshots) — the app
holds no state of its own.

## Operations notes

- **Session cleanup** runs in-process: a background goroutine deletes
  expired sessions hourly (logged when rows are removed). It stops
  with the server during graceful shutdown.
- **Upgrades** are safe to run in place: migrations are transactional
  and skipped when already applied. Down before up only if you
  reviewed the `.down.sql` yourself.
- **Concurrent boots are safe.** A rolling restart starts several
  replicas at once, and each applies pending migrations on boot. The
  runner serialises them with a database lock — `pg_advisory_xact_lock`
  on PostgreSQL, `BEGIN IMMEDIATE` on SQLite — so the losers wait and
  then find the work done instead of failing on a duplicate
  `CREATE TABLE`. The lock is held by the migration transaction, so it
  is released on commit, rollback or connection loss.
- **Sessions roll over.** The server pushes a session's expiry forward
  on activity and re-issues the browser cookie with the same deadline,
  so an active user is never logged out by a stale cookie and an idle
  one lapses at the session's own expiry.
- **Scaling**: one process per SQLite file. If you need multiple app
  instances, move to [PostgreSQL](#postgresql) first, then run N
  binaries behind a load balancer — sessions live in the database, so
  any instance can serve any request.
