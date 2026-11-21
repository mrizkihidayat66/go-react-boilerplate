-- Initial schema: users and sessions (PostgreSQL).
--
-- Keep this file in lockstep with migrations/sqlite/0001_create_users.up.sql:
-- same tables, columns and constraints, with only the dialect differences:
--
--   INTEGER PRIMARY KEY AUTOINCREMENT      -> BIGSERIAL PRIMARY KEY
--   DATETIME                               -> TIMESTAMPTZ
--   TEXT ... UNIQUE COLLATE NOCASE         -> unique index on LOWER(email)
--   INTEGER CHECK (is_active IN (0,1))     -> BOOLEAN
--
-- No extension is required: case-insensitive email uniqueness uses a
-- functional unique index rather than CITEXT, so a stock PostgreSQL
-- server is enough.

CREATE TABLE users (
    id              BIGSERIAL    PRIMARY KEY,
    name            TEXT         NOT NULL,
    email           TEXT         NOT NULL,
    password_hash   TEXT         NOT NULL,
    role            TEXT         NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL
);

-- Case-insensitive email uniqueness, the counterpart of SQLite's
-- COLLATE NOCASE. The service layer lowercases emails before writing; this
-- index is the database-level backstop (and covers writes that bypass the
-- service). Named idx_users_email to match the GORM tag on models.User.
CREATE UNIQUE INDEX idx_users_email ON users (LOWER(email));

CREATE TABLE sessions (
    id           TEXT         PRIMARY KEY,          -- UUID session id
    user_id      BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   TEXT         NOT NULL UNIQUE,      -- SHA-256 of the cookie token
    expires_at   TIMESTAMPTZ  NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL,
    last_used_at TIMESTAMPTZ  NOT NULL
);

CREATE INDEX idx_sessions_user_id    ON sessions(user_id);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);

-- The first registered user becomes the admin (see UserService.Create).
