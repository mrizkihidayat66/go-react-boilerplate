# syntax=docker/dockerfile:1

# ---- Stage 1: build the SPA ----
FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
# Output goes to ../internal/webui/dist (see vite.config.ts), which the
# Go build embeds in stage 2.
RUN npm run build

# ---- Stage 2: build the Go binary with the SPA embedded ----
FROM golang:1.27-alpine AS server
# Declared so the build arg from docker-compose (or --build-arg) is in
# scope for the -ldflags below; otherwise the binary always says "dev".
ARG VERSION=dev
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/internal/webui/dist ./internal/webui/dist
RUN CGO_ENABLED=0 GOOS=linux go build \
    -ldflags "-s -w -X github.com/mrizkihidayat66/go-react-boilerplate/internal/httpapi.Version=${VERSION:-dev}" \
    -o /out/server ./cmd/server
# The runtime user owns the data directory. Docker copies a fresh named
# volume's contents and ownership from the image's mount point, so
# `docker compose up` yields a /data the non-root process can write to
# without a shell or an entrypoint script (distroless has neither).
RUN mkdir -p /out/data && chown 65532:65532 /out/data

# ---- Stage 3: minimal runtime ----
# distroless/static rather than scratch: it is still a single static
# binary with no shell or package manager, but it ships the CA bundle at
# /etc/ssl/certs/ca-certificates.crt. That is what makes
# DATABASE_URL=...?sslmode=verify-full&sslrootcert=system possible —
# without a root store pgx cannot verify a PostgreSQL server's
# certificate, so the only option on scratch was sslmode=require, which
# encrypts but does not authenticate the server (see docs/deployment.md).
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=server /out/server /server
# SQLite database and uploads live here; mount a volume on /data. The
# image runs as uid 65532 (distroless "nonroot"), so the directory is
# created with that ownership in the build stage above.
COPY --from=server --chown=nonroot:nonroot /out/data /data
VOLUME /data
ENV APP_ENV=production \
    DB_PATH=/data/app.db \
    PORT=8080
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/server"]
