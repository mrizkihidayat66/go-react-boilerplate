package database

import (
	"context"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestMigrateIdempotent(t *testing.T) {
	db, err := gorm.Open(sqlite.Open("file:migtest?mode=memory"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if err := Migrate(context.Background(), db); err != nil {
		t.Fatalf("first migrate: %v", err)
	}
	// Second run applies nothing and succeeds.
	if err := Migrate(context.Background(), db); err != nil {
		t.Fatalf("second migrate: %v", err)
	}

	// The users table exists with expected columns.
	var count int64
	db.Raw("SELECT COUNT(*) FROM users").Scan(&count)
	if count != 0 {
		t.Fatalf("users count = %d, want 0", count)
	}
	for _, col := range []string{"id", "name", "email", "password_hash", "role", "is_active", "created_at", "updated_at"} {
		var n int64
		db.Raw("SELECT COUNT(*) FROM pragma_table_info('users') WHERE name = ?", col).Scan(&n)
		if n != 1 {
			t.Errorf("column %s missing", col)
		}
	}

	// schema_migrations recorded the version.
	var version int64
	db.Raw("SELECT MAX(version) FROM schema_migrations").Scan(&version)
	if version != 1 {
		t.Fatalf("schema version = %d, want 1", version)
	}
}

func TestMigrationDialect(t *testing.T) {
	// Each dialector maps to its own embedded migration set.
	sqliteDB, err := gorm.Open(sqlite.Open("file:dialect?mode=memory"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if got, err := migrationDialect(sqliteDB); err != nil || got != "sqlite" {
		t.Fatalf("sqlite dialect = %q, %v; want sqlite", got, err)
	}

	// gorm.Open does not dial, so this needs no server.
	pgDB, err := gorm.Open(postgresDialector("host=127.0.0.1 dbname=unused"), &gorm.Config{DisableAutomaticPing: true})
	if err != nil {
		t.Fatalf("open postgres dialector: %v", err)
	}
	if got, err := migrationDialect(pgDB); err != nil || got != "postgres" {
		t.Fatalf("postgres dialect = %q, %v; want postgres", got, err)
	}
}

func TestMigrationSetsMatch(t *testing.T) {
	// Both dialects must ship the same versions with the same filenames, or
	// a database migrated on one would be missing schema the other has.
	// Adding a migration means adding it to both directories.
	byDialect := map[string]map[int64]string{}
	for _, dialect := range []string{"sqlite", "postgres"} {
		files, err := upMigrations(dialect)
		if err != nil {
			t.Fatalf("%s: %v", dialect, err)
		}
		if len(files) == 0 {
			t.Fatalf("%s: no migrations found", dialect)
		}
		byDialect[dialect] = map[int64]string{}
		for _, m := range files {
			byDialect[dialect][m.version] = m.name
		}
	}

	sqliteSet, pgSet := byDialect["sqlite"], byDialect["postgres"]
	for v, name := range sqliteSet {
		if pgName, ok := pgSet[v]; !ok {
			t.Errorf("version %d (%s) is missing from postgres migrations", v, name)
		} else if pgName != name {
			t.Errorf("version %d: sqlite %q, postgres %q — keep filenames identical", v, name, pgName)
		}
	}
	for v, name := range pgSet {
		if _, ok := sqliteSet[v]; !ok {
			t.Errorf("version %d (%s) is missing from sqlite migrations", v, name)
		}
	}
}

func TestWithSQLitePragmas(t *testing.T) {
	got := withSQLitePragmas("data/app.db")
	for _, pragma := range []string{"_pragma=foreign_keys(1)", "_pragma=busy_timeout(5000)", "_pragma=journal_mode(WAL)"} {
		if !strings.Contains(got, pragma) {
			t.Errorf("dsn %q missing %q", got, pragma)
		}
	}
	if strings.Contains(got, "?") && strings.Contains(strings.SplitN(got, "?", 2)[1], "?") {
		t.Errorf("dsn %q has doubled question mark", got)
	}
	// A DSN that already has parameters appends with &.
	got = withSQLitePragmas("file:x?mode=memory")
	if !strings.HasPrefix(got, "file:x?mode=memory&_pragma=") {
		t.Errorf("appended dsn = %q", got)
	}
}
