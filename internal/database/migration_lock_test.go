package database

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"gorm.io/gorm"
)

// openFileDB opens a file-backed SQLite database through the real Open
// path (so the production pragmas and _txlock apply) and closes it when
// the test ends.
func openFileDB(t *testing.T, path string) *gorm.DB {
	t.Helper()
	db, err := Open("sqlite", path, 4, 4)
	if err != nil {
		t.Fatalf("open %s: %v", path, err)
	}
	t.Cleanup(func() {
		if sqlDB, err := db.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})
	return db
}

// migrateConcurrently runs Migrate from n goroutines released at the same
// instant, and returns their errors.
func migrateConcurrently(t *testing.T, dbs []*gorm.DB) []error {
	t.Helper()
	var start sync.WaitGroup
	start.Add(1)
	errs := make([]error, len(dbs))
	var done sync.WaitGroup
	for i, db := range dbs {
		done.Add(1)
		go func(i int, db *gorm.DB) {
			defer done.Done()
			start.Wait()
			ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
			defer cancel()
			errs[i] = Migrate(ctx, db)
		}(i, db)
	}
	start.Done()
	done.Wait()
	return errs
}

// useMigrationSource swaps the embedded migration files for a test
// filesystem for the duration of the test, and restores it afterwards.
func useMigrationSource(t *testing.T, dir string) {
	t.Helper()
	prev := migrationSource
	migrationSource = os.DirFS(dir)
	t.Cleanup(func() { migrationSource = prev })
}

// writeMigrationFile writes dir/migrations/sqlite/<name>.
func writeMigrationFile(t *testing.T, dir, name, sqlText string) {
	t.Helper()
	migDir := filepath.Join(dir, "migrations", "sqlite")
	if err := os.MkdirAll(migDir, 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(migDir, name), []byte(sqlText), 0o644); err != nil {
		t.Fatalf("write %s: %v", name, err)
	}
}

// TestMigrateConcurrentFileBacked models a rolling restart: the database
// is already at version 1, a new release ships version 2, and several
// independent connections run the migration runner at the same moment.
//
// This is a smoke test, not the discriminator. It is worth keeping — it
// exercises the real runner from many pools at once — but it does not by
// itself prove the lock: on a fresh database the first write statement
// (CREATE TABLE IF NOT EXISTS schema_migrations) already waits on the
// busy timeout, so the runners serialise by accident even with deferred
// transactions. TestMigrateWaitsForAnotherRunner is the deterministic
// proof; it fails without _txlock=immediate.
func TestMigrateConcurrentFileBacked(t *testing.T) {
	dir := t.TempDir()
	useMigrationSource(t, dir)
	writeMigrationFile(t, dir, "0001_create_users.up.sql",
		`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);`)
	writeMigrationFile(t, dir, "0002_create_posts.up.sql",
		`CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT);
CREATE INDEX idx_posts_title ON posts(title);`)

	path := filepath.Join(t.TempDir(), "app.db")

	// Bring the database to version 1 with the current release's runner.
	base := openFileDB(t, path)
	if err := Migrate(context.Background(), base); err != nil {
		t.Fatalf("baseline migrate: %v", err)
	}

	// Open every connection before starting, so the contention is inside
	// the runner rather than in opening the file.
	const runners = 8
	dbs := make([]*gorm.DB, 0, runners)
	for i := 0; i < runners; i++ {
		dbs = append(dbs, openFileDB(t, path))
	}

	for i, err := range migrateConcurrently(t, dbs) {
		if err != nil {
			t.Errorf("runner %d failed: %v", i, err)
		}
	}
	if t.Failed() {
		t.Fatal("concurrent migration of a pending version must be safe; every replica boots at once")
	}

	db := dbs[0]
	// Exactly one record per version: nobody applied version 2 twice.
	var rows int64
	if err := db.Raw(`SELECT COUNT(*) FROM schema_migrations`).Scan(&rows).Error; err != nil {
		t.Fatalf("count migrations: %v", err)
	}
	if rows != 2 {
		t.Errorf("schema_migrations has %d rows, want 2", rows)
	}

	var version int64
	if err := db.Raw(`SELECT COALESCE(MAX(version), 0) FROM schema_migrations`).Scan(&version).Error; err != nil {
		t.Fatalf("read version: %v", err)
	}
	if version != 2 {
		t.Errorf("schema version = %d, want 2", version)
	}

	// Both tables exist, and the multi-statement file applied in full
	// (its index is present), so the schema is not half-applied.
	for _, object := range []string{"users", "posts", "idx_posts_title"} {
		var n int64
		if err := db.Raw(`SELECT COUNT(*) FROM sqlite_master WHERE name = ?`, object).Scan(&n).Error; err != nil {
			t.Fatalf("look up %s: %v", object, err)
		}
		if n != 1 {
			t.Errorf("%s missing after concurrent migration", object)
		}
	}

	// A further boot finds nothing to do.
	if err := Migrate(context.Background(), db); err != nil {
		t.Fatalf("migrate after the race: %v", err)
	}
}

// TestMigrateConcurrentSharedPool covers the same race inside one process
// sharing a single pool, which must also serialise rather than interleave.
func TestMigrateConcurrentSharedPool(t *testing.T) {
	path := filepath.Join(t.TempDir(), "shared.db")
	db := openFileDB(t, path)

	dbs := make([]*gorm.DB, 8)
	for i := range dbs {
		dbs[i] = db
	}
	for i, err := range migrateConcurrently(t, dbs) {
		if err != nil {
			t.Errorf("runner %d: %v", i, err)
		}
	}

	var rows int64
	if err := db.Raw(`SELECT COUNT(*) FROM schema_migrations`).Scan(&rows).Error; err != nil {
		t.Fatalf("count: %v", err)
	}
	if rows != 1 {
		t.Errorf("schema_migrations has %d rows, want 1", rows)
	}
}

// TestSQLiteMigrationUsesImmediateTransactions pins the mechanism the lock
// depends on. Without _txlock=immediate the DSN falls back to deferred
// transactions, where two runners can both read version 0 before either
// writes — the bug this change fixes.
func TestSQLiteMigrationUsesImmediateTransactions(t *testing.T) {
	dsn := withSQLitePragmas("data/app.db")
	if !strings.Contains(dsn, "_txlock=immediate") {
		t.Fatalf("dsn %q must contain _txlock=immediate", dsn)
	}
	// Appending must not corrupt an existing query string.
	dsn = withSQLitePragmas("file:x.db?cache=shared")
	if !strings.HasPrefix(dsn, "file:x.db?cache=shared&") {
		t.Fatalf("dsn %q must append with &", dsn)
	}
	if !strings.Contains(dsn, "_txlock=immediate") {
		t.Fatalf("dsn %q must contain _txlock=immediate", dsn)
	}
}

// TestAcquireMigrationLockRejectsUnknownDialect makes sure a future third
// dialect cannot silently migrate without a lock.
func TestAcquireMigrationLockRejectsUnknownDialect(t *testing.T) {
	err := acquireMigrationLock(nil, "mysql")
	if err == nil {
		t.Fatal("expected an error for a dialect without a migration lock")
	}
	if !strings.Contains(err.Error(), "mysql") {
		t.Fatalf("error should name the dialect, got: %v", err)
	}
}

// TestIsSQLiteBusy classifies the contention errors the retry loop must
// absorb, and makes sure real failures are not retried.
func TestIsSQLiteBusy(t *testing.T) {
	busy := []string{
		"database is locked (5) (SQLITE_BUSY)",
		"database table is locked",
		"SQLITE_BUSY",
	}
	for _, msg := range busy {
		if !isSQLiteBusy(errString(msg)) {
			t.Errorf("%q should be treated as contention", msg)
		}
	}
	for _, msg := range []string{
		"no such table: users",
		"UNIQUE constraint failed: schema_migrations.version",
		"",
	} {
		if isSQLiteBusy(errString(msg)) {
			t.Errorf("%q must not be retried as contention", msg)
		}
	}
	if isSQLiteBusy(nil) {
		t.Error("nil must not be contention")
	}
}

type errString string

func (e errString) Error() string { return string(e) }

// TestMigrateWaitsForAnotherRunner is the deterministic form of the
// migration-lock proof. One connection holds the migration transaction
// open while a second connection starts its own run: the second must not
// read the schema version until the first has committed.
//
// Without the lock the second runner's deferred transaction reads the
// stale version immediately, applies the same pending migration and fails
// with "table ... already exists" — or, worse, records it twice. With
// _txlock=immediate its BEGIN blocks until the first runner finishes, and
// it then finds the work done.
func TestMigrateWaitsForAnotherRunner(t *testing.T) {
	dir := t.TempDir()
	useMigrationSource(t, dir)
	writeMigrationFile(t, dir, "0001_create_users.up.sql",
		`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);`)
	writeMigrationFile(t, dir, "0002_create_posts.up.sql",
		`CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT);`)

	path := filepath.Join(t.TempDir(), "app.db")

	// Bring the database to version 1 first.
	if err := Migrate(context.Background(), openFileDB(t, path)); err != nil {
		t.Fatalf("baseline migrate: %v", err)
	}

	first := openFileDB(t, path)
	second := openFileDB(t, path)

	const hold = 700 * time.Millisecond
	firstHolding := make(chan struct{})
	firstDone := make(chan error, 1)
	go func() {
		firstDone <- first.Transaction(func(tx *gorm.DB) error {
			if err := acquireMigrationLock(tx, "sqlite"); err != nil {
				return err
			}
			close(firstHolding)
			time.Sleep(hold)
			return nil
		})
	}()

	<-firstHolding
	start := time.Now()
	err := Migrate(context.Background(), second)
	waited := time.Since(start)
	if err != nil {
		t.Fatalf("second runner: %v", err)
	}
	if err := <-firstDone; err != nil {
		t.Fatalf("first runner: %v", err)
	}

	if waited < hold/2 {
		t.Fatalf("second runner finished in %v while another held the migration lock for %v: "+
			"it did not serialise", waited, hold)
	}

	// Exactly one record for the pending migration.
	var rows int64
	if err := second.Raw(`SELECT COUNT(*) FROM schema_migrations WHERE version = 2`).Scan(&rows).Error; err != nil {
		t.Fatalf("count: %v", err)
	}
	if rows != 1 {
		t.Errorf("version 2 recorded %d times, want 1", rows)
	}
}
