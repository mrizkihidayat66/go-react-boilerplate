// Package database opens the GORM connection and runs SQL migrations.
package database

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/stdlib"
	gormpostgres "gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Migrations are kept per dialect. The DDL genuinely differs between the
// two (identity columns, timestamp and boolean types, how a case-
// insensitive unique email is expressed), so two small, readable sets beat
// one file full of conditionals. Both directories use the same version
// numbers, and a database records which set it applied in
// schema_migrations — so a SQLite database never picks up Postgres DDL.
//
//go:embed migrations/sqlite/*.sql migrations/postgres/*.sql
var migrationFS embed.FS

// migrationSource is the filesystem the runner reads from. It is the
// embedded files in production; tests substitute a synthetic set to
// exercise a pending migration without shipping throwaway SQL files.
var migrationSource fs.FS = migrationFS

// Open connects to the database described by driver and dsn, applies
// SQLite pragmas when appropriate, and returns the GORM handle.
//
// For SQLite the DSN is a file path; pragmas (WAL, foreign_keys,
// busy_timeout) are appended as query parameters, which the glebarez
// driver passes through to the underlying engine. For PostgreSQL the DSN
// is a libpq connection URL or keyword string; the server owns its
// storage, so nothing is created on disk and no pragmas apply.
func Open(driver, dsn string, maxOpen, maxIdle int) (*gorm.DB, error) {
	var dialector gorm.Dialector
	switch driver {
	case "sqlite", "":
		if dsn == "" {
			dsn = "data/app.db"
		}
		if err := ensureDir(filepath.Dir(dsn)); err != nil {
			return nil, fmt.Errorf("database: create data dir: %w", err)
		}
		dsn = withSQLitePragmas(dsn)
		dialector = sqlite.Open(dsn)
	case "postgres":
		if dsn == "" {
			return nil, fmt.Errorf("database: postgres requires a DSN (set DATABASE_URL)")
		}
		dialector = postgresDialector(dsn)
	default:
		return nil, fmt.Errorf("database: unsupported driver %q", driver)
	}

	db, err := gorm.Open(dialector, &gorm.Config{
		Logger:  logger.Default.LogMode(logger.Silent),
		NowFunc: func() time.Time { return time.Now().UTC() },
	})
	if err != nil {
		return nil, fmt.Errorf("database: open %s: %w", driver, err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, err
	}
	sqlDB.SetMaxOpenConns(maxOpen)
	sqlDB.SetMaxIdleConns(maxIdle)
	sqlDB.SetConnMaxLifetime(time.Hour)

	return db, nil
}

// Close closes the underlying *sql.DB pool. Call it once the HTTP server
// has stopped so in-flight requests finish before their connections are
// torn down.
func Close(db *gorm.DB) error {
	sqlDB, err := db.DB()
	if err != nil {
		return fmt.Errorf("database: close: %w", err)
	}
	if err := sqlDB.Close(); err != nil {
		return fmt.Errorf("database: close: %w", err)
	}
	return nil
}

// postgresDialector builds the GORM dialector for a Postgres DSN.
//
// It differs from gormpostgres.Open in one way: timestamps are scanned in
// UTC. The application writes UTC everywhere (gorm.Config.NowFunc), but
// pgx decodes a timestamptz into the host process's local zone unless told
// otherwise — which would make API responses depend on where the server
// happens to run, and differ from the SQLite path. Registering the codec
// with ScanLocation UTC makes both dialects report the same instant in the
// same zone.
func postgresDialector(dsn string) gorm.Dialector {
	return gormpostgres.New(gormpostgres.Config{
		DSN: dsn,
		OptionOpenDB: []stdlib.OptionOpenDB{
			stdlib.OptionAfterConnect(func(_ context.Context, conn *pgx.Conn) error {
				conn.TypeMap().RegisterType(&pgtype.Type{
					Name:  "timestamptz",
					OID:   pgtype.TimestamptzOID,
					Codec: &pgtype.TimestamptzCodec{ScanLocation: time.UTC},
				})
				return nil
			}),
		},
	})
}

// withSQLitePragmas appends connection pragmas to a SQLite DSN. WAL mode
// lets readers proceed while a writer holds the database, foreign_keys
// enforces declared relations, and busy_timeout makes concurrent writers
// wait briefly instead of failing immediately.
//
// _txlock=immediate makes every transaction take the write lock at BEGIN
// rather than upgrading lazily on its first write. That is what serialises
// concurrent boot migrations: a second process blocks in BEGIN until the
// first has committed, then reads the already-applied version and does
// nothing. It also removes SQLite's deferred-transaction upgrade deadlock,
// where two readers both try to become the writer and one gets SQLITE_BUSY.
func withSQLitePragmas(dsn string) string {
	// The glebarez driver accepts pragmas as repeated _pragma query
	// parameters (url.Values.Set would drop all but the last).
	sep := "?"
	if strings.Contains(dsn, "?") {
		sep = "&"
	}
	return dsn + sep + "_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_txlock=immediate"
}

// ensureDir creates dir (and parents) if it does not exist. It skips the
// dot, meaning the current directory.
func ensureDir(dir string) error {
	if dir == "" || dir == "." {
		return nil
	}
	return os.MkdirAll(dir, 0o755)
}

// migrationLockKey is the PostgreSQL advisory lock that serialises
// concurrent migration runs. It is a fixed constant — every instance of
// this application that shares a database must agree on it — and is
// unrelated to any application data.
const migrationLockKey int64 = 0x6772_626d_6967_7231 // "grbmigr1"

// sqliteBusyRetry is how long a SQLite migration keeps retrying while
// another process holds the write lock. The busy_timeout pragma already
// makes the driver wait; this covers the case where the winner takes
// longer than that to finish.
const sqliteBusyRetry = 30 * time.Second

// Migrate applies embedded SQL migrations newer than the recorded
// version. The set is chosen from the connection's dialect:
//
//	migrations/sqlite/0001_create_users.up.sql
//	migrations/postgres/0001_create_users.up.sql
//
// Files are named <version>_<description>.up.sql (applied in version
// order); a matching .down.sql is kept as manual rollback documentation
// and is never executed by this runner.
//
// The whole run happens in one transaction, and that transaction holds a
// database-level lock, so several instances starting at once (a rolling
// restart behind a load balancer) cannot both read version 0 and both try
// to CREATE TABLE: the loser waits, then finds the work already done.
//
//   - PostgreSQL: pg_advisory_xact_lock. The transaction-scoped variant
//     releases the lock automatically on commit, rollback or connection
//     loss, so there is no unlock call that could be skipped on an error
//     path.
//   - SQLite: BEGIN IMMEDIATE (set as _txlock=immediate in the DSN, see
//     withSQLitePragmas). It takes the write lock at BEGIN, so a second
//     process blocks before it can read the version. A busy timeout that
//     expires is retried, since the transaction is atomic.
//
// schema_migrations is created here rather than by a migration file: its
// shape is identical on both dialects.
func Migrate(ctx context.Context, db *gorm.DB) error {
	dialect, err := migrationDialect(db)
	if err != nil {
		return err
	}

	files, err := upMigrations(dialect)
	if err != nil {
		return err
	}
	return migrate(ctx, db, dialect, files)
}

// migrate is Migrate with the migration set supplied, so a test can
// create the pending-migration state that a real upgrade has — the state
// in which the race actually happens.
func migrate(ctx context.Context, db *gorm.DB, dialect string, files []migration) error {
	run := func(tx *gorm.DB) error {
		if err := acquireMigrationLock(tx, dialect); err != nil {
			return err
		}
		return applyMigrations(ctx, tx, dialect, files)
	}

	if dialect == "sqlite" {
		return retrySQLiteBusy(ctx, func() error {
			return db.WithContext(ctx).Transaction(run)
		})
	}
	return db.WithContext(ctx).Transaction(run)
}

// acquireMigrationLock takes the dialect's migration lock for the current
// transaction. Must be the first statement in it.
func acquireMigrationLock(tx *gorm.DB, dialect string) error {
	switch dialect {
	case "postgres":
		rows, err := tx.Raw(`SELECT pg_advisory_xact_lock(?)`, migrationLockKey).Rows()
		if err != nil {
			return fmt.Errorf("database: acquire migration lock: %w", err)
		}
		// Closing the rows frees the connection for the statements that
		// follow; the lock itself is held by the transaction until it ends.
		if err := rows.Close(); err != nil {
			return fmt.Errorf("database: acquire migration lock: %w", err)
		}
		if err := rows.Err(); err != nil {
			return fmt.Errorf("database: acquire migration lock: %w", err)
		}
		return nil
	case "sqlite":
		// BEGIN IMMEDIATE (from _txlock=immediate) is the lock; there is
		// nothing extra to do. A database opened without that DSN
		// parameter — as some tests do — simply has no cross-process lock.
		return nil
	default:
		return fmt.Errorf("database: no migration lock for dialect %q", dialect)
	}
}

// applyMigrations reads the recorded version and applies every newer file.
// It runs inside the caller's transaction, after the lock is held.
func applyMigrations(ctx context.Context, tx *gorm.DB, dialect string, files []migration) error {
	if err := tx.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
		version INTEGER PRIMARY KEY,
		name    TEXT NOT NULL,
		applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`).Error; err != nil {
		return fmt.Errorf("database: create schema_migrations: %w", err)
	}

	var current int64
	if err := tx.Raw(`SELECT COALESCE(MAX(version), 0) FROM schema_migrations`).Scan(&current).Error; err != nil {
		return fmt.Errorf("database: read schema version: %w", err)
	}

	for _, m := range files {
		if m.version <= current {
			continue
		}
		sqlText, err := fs.ReadFile(migrationSource, path.Join("migrations", dialect, m.name))
		if err != nil {
			return fmt.Errorf("database: read migration %s: %w", m.name, err)
		}
		// One Exec for the whole file. That is safe on both drivers: the
		// pgx stdlib connection uses the simple query protocol whenever a
		// statement carries no bind arguments, and that protocol accepts
		// multiple semicolon-separated statements — so this stays a single
		// round trip and still runs inside the transaction.
		if err := tx.Exec(string(sqlText)).Error; err != nil {
			return fmt.Errorf("apply %s: %w", m.name, err)
		}
		if err := tx.Exec(`INSERT INTO schema_migrations (version, name) VALUES (?, ?)`, m.version, m.name).Error; err != nil {
			return fmt.Errorf("record %s: %w", m.name, err)
		}
		slog.InfoContext(ctx, "migration applied", "dialect", dialect, "version", m.version, "name", m.name)
	}
	return nil
}

// retrySQLiteBusy runs fn, retrying while SQLite reports the database as
// locked. The whole run is one transaction, so a retry starts from a clean
// slate. Errors that are not contention are returned immediately.
func retrySQLiteBusy(ctx context.Context, fn func() error) error {
	deadline := time.Now().Add(sqliteBusyRetry)
	delay := 25 * time.Millisecond
	for {
		err := fn()
		if err == nil || !isSQLiteBusy(err) {
			return err
		}
		if time.Now().After(deadline) {
			return fmt.Errorf("database: migrate: database stayed locked for %s: %w", sqliteBusyRetry, err)
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("database: migrate: %w", ctx.Err())
		case <-time.After(delay):
		}
		if delay < 500*time.Millisecond {
			delay *= 2
		}
	}
}

// isSQLiteBusy reports whether err is SQLite's "database is locked" /
// SQLITE_BUSY family, which is contention rather than a broken schema.
func isSQLiteBusy(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "database is locked") ||
		strings.Contains(msg, "database table is locked") ||
		strings.Contains(msg, "sqlite_busy")
}

// migrationDialect maps the open connection's dialect to its migrations
// subdirectory. GORM reports the dialector name ("sqlite", "postgres");
// anything else is refused rather than silently applying the wrong DDL.
func migrationDialect(db *gorm.DB) (string, error) {
	switch name := db.Name(); name {
	case "sqlite", "postgres":
		return name, nil
	default:
		return "", fmt.Errorf("database: no migrations for dialect %q", name)
	}
}

type migration struct {
	version int64
	name    string
}

func upMigrations(dialect string) ([]migration, error) {
	entries, err := fs.Glob(migrationSource, path.Join("migrations", dialect, "*.up.sql"))
	if err != nil {
		return nil, err
	}
	out := make([]migration, 0, len(entries))
	for _, name := range entries {
		ver, err := strconv.ParseInt(strings.SplitN(filepath.Base(name), "_", 2)[0], 10, 64)
		if err != nil {
			return nil, fmt.Errorf("database: migration %q: filename must start with a numeric version", name)
		}
		out = append(out, migration{version: ver, name: filepath.Base(name)})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].version < out[j].version })
	// Detect duplicate version numbers, which would silently skip a file.
	seen := map[int64]bool{}
	for _, m := range out {
		if seen[m.version] {
			return nil, fmt.Errorf("database: duplicate migration version %d", m.version)
		}
		seen[m.version] = true
	}
	return out, nil
}
