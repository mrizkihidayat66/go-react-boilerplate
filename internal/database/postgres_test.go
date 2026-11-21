package database_test

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/database"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/models"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/services"
)

// TestPostgresIntegration exercises the PostgreSQL path end to end against
// a real server: the embedded migrations (including the multi-statement
// 0001 file through a single Exec), then the users and sessions services on
// top of them.
//
// It runs only when POSTGRES_TEST_DSN is set, so `go test ./...` stays
// hermetic and offline. Point the variable at a disposable database; the
// test creates and drops its own schema and never touches other tables:
//
//	docker run -d --name grb-pg-test -p 5434:5432 \
//	  -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=test postgres:17
//	POSTGRES_TEST_DSN='postgres://test:test@127.0.0.1:5434/test?sslmode=disable' \
//	  go test ./internal/database -run TestPostgresIntegration -v
func TestPostgresIntegration(t *testing.T) {
	dsn := os.Getenv("POSTGRES_TEST_DSN")
	if dsn == "" {
		t.Skip("POSTGRES_TEST_DSN not set; skipping PostgreSQL integration test")
	}
	ctx := context.Background()

	// Isolate the test in a throwaway schema. pgx passes unknown DSN
	// parameters through as connection runtime parameters, so search_path
	// applies to every connection in the pool — not just one.
	schema := "grb_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	admin, err := database.Open("postgres", dsn, 1, 1)
	if err != nil {
		t.Fatalf("open admin connection: %v", err)
	}
	if err := admin.Exec("CREATE SCHEMA " + schema).Error; err != nil {
		t.Fatalf("create schema %s: %v", schema, err)
	}
	t.Cleanup(func() {
		if err := admin.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Errorf("drop schema %s: %v", schema, err)
		}
		if sqlDB, err := admin.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})

	db, err := database.Open("postgres", withSearchPath(dsn, schema), 2, 2)
	if err != nil {
		t.Fatalf("open test connection: %v", err)
	}
	t.Cleanup(func() {
		if sqlDB, err := db.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})

	// Apply the real migrations, then prove a second run is a no-op.
	if err := database.Migrate(ctx, db); err != nil {
		t.Fatalf("first migrate: %v", err)
	}
	if err := database.Migrate(ctx, db); err != nil {
		t.Fatalf("second migrate (idempotency): %v", err)
	}
	var version int64
	if err := db.Raw(`SELECT COALESCE(MAX(version), 0) FROM schema_migrations`).Scan(&version).Error; err != nil {
		t.Fatalf("read schema version: %v", err)
	}
	if version != 1 {
		t.Fatalf("schema version = %d, want 1", version)
	}

	// Users: create, read back, and confirm the dialect-specific column
	// types round-trip through the GORM model (BIGSERIAL id, BOOLEAN
	// is_active, TIMESTAMPTZ timestamps).
	users := services.NewUserService(db)
	created, err := users.Create(ctx, services.CreateUserInput{
		Name:     "Ada Lovelace",
		Email:    "Ada@Example.COM",
		Password: "password123",
		IsActive: true,
	})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	if created.ID == 0 {
		t.Fatal("created user has id 0 (BIGSERIAL did not populate it)")
	}

	got, err := users.GetByID(ctx, created.ID)
	if err != nil {
		t.Fatalf("get user: %v", err)
	}
	if got.Email != "ada@example.com" {
		t.Errorf("email = %q, want lowercased", got.Email)
	}
	if got.Role != models.RoleAdmin {
		t.Errorf("role = %q, want admin for the first user", got.Role)
	}
	if !got.IsActive {
		t.Error("is_active did not round-trip as true")
	}
	if got.CreatedAt.IsZero() || got.UpdatedAt.IsZero() {
		t.Error("timestamps did not round-trip")
	}
	// Timestamps come back in UTC, matching the SQLite path, regardless of
	// the host process's local zone.
	if _, offset := got.CreatedAt.Zone(); offset != 0 {
		t.Errorf("created_at zone offset = %d, want 0 (UTC)", offset)
	}

	// Case-insensitive uniqueness, enforced by the LOWER(email) index.
	_, err = users.Create(ctx, services.CreateUserInput{
		Name:     "Ada Again",
		Email:    "ADA@EXAMPLE.COM",
		Password: "password123",
		IsActive: true,
	})
	if !errors.Is(err, services.ErrEmailTaken) {
		t.Fatalf("duplicate email error = %v, want ErrEmailTaken", err)
	}

	// Sessions: login writes a row, Resolve reads it back with its user.
	auth := services.NewAuthService(db, time.Hour)
	token, loggedIn, err := auth.Login(ctx, "ADA@EXAMPLE.COM", "password123")
	if err != nil {
		t.Fatalf("login: %v", err)
	}
	if loggedIn.ID != created.ID {
		t.Fatalf("login user id = %d, want %d", loggedIn.ID, created.ID)
	}

	session, sessionUser, err := auth.Resolve(ctx, token)
	if err != nil {
		t.Fatalf("resolve session: %v", err)
	}
	if session.ID == "" {
		t.Error("resolved session has empty id")
	}
	if session.UserID != created.ID {
		t.Errorf("session user_id = %d, want %d", session.UserID, created.ID)
	}
	if sessionUser.Email != "ada@example.com" {
		t.Errorf("resolved user email = %q", sessionUser.Email)
	}
	if !session.ExpiresAt.After(time.Now()) {
		t.Errorf("session expires_at %v is not in the future", session.ExpiresAt)
	}

	// Logout deletes the row; resolving the token afterwards must fail.
	if err := auth.Logout(ctx, token); err != nil {
		t.Fatalf("logout: %v", err)
	}
	if _, _, err := auth.Resolve(ctx, token); !errors.Is(err, services.ErrUnauthorized) {
		t.Fatalf("resolve after logout = %v, want ErrUnauthorized", err)
	}
}

// TestPostgresMigrationLock runs the migration runner concurrently from
// several independent pools against one schema. This is the PostgreSQL
// half of the boot-lock fix: pg_advisory_xact_lock must serialise the
// runners, so every one succeeds and exactly one migration record exists.
//
// Gated on POSTGRES_TEST_DSN like the integration test above.
func TestPostgresMigrationLock(t *testing.T) {
	dsn := os.Getenv("POSTGRES_TEST_DSN")
	if dsn == "" {
		t.Skip("POSTGRES_TEST_DSN not set; skipping PostgreSQL migration-lock test")
	}
	ctx := context.Background()

	schema := "grb_lock_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	admin, err := database.Open("postgres", dsn, 1, 1)
	if err != nil {
		t.Fatalf("open admin connection: %v", err)
	}
	if err := admin.Exec("CREATE SCHEMA " + schema).Error; err != nil {
		t.Fatalf("create schema %s: %v", schema, err)
	}
	t.Cleanup(func() {
		if err := admin.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Errorf("drop schema %s: %v", schema, err)
		}
		if sqlDB, err := admin.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})

	// Independent pools, each with a single connection, so the lock has to
	// do the work rather than a shared pool's serialisation.
	const runners = 6
	dbs := make([]*gorm.DB, 0, runners)
	for i := 0; i < runners; i++ {
		db, err := database.Open("postgres", withSearchPath(dsn, schema), 1, 1)
		if err != nil {
			t.Fatalf("open runner %d: %v", i, err)
		}
		t.Cleanup(func() {
			if sqlDB, err := db.DB(); err == nil {
				_ = sqlDB.Close()
			}
		})
		dbs = append(dbs, db)
	}

	var start sync.WaitGroup
	start.Add(1)
	errs := make([]error, runners)
	var done sync.WaitGroup
	for i, db := range dbs {
		done.Add(1)
		go func(i int, db *gorm.DB) {
			defer done.Done()
			start.Wait()
			errs[i] = database.Migrate(ctx, db)
		}(i, db)
	}
	start.Done()
	done.Wait()

	for i, err := range errs {
		if err != nil {
			t.Errorf("runner %d: %v", i, err)
		}
	}

	var rows int64
	if err := dbs[0].Raw(`SELECT COUNT(*) FROM schema_migrations`).Scan(&rows).Error; err != nil {
		t.Fatalf("count migrations: %v", err)
	}
	if rows != 1 {
		t.Errorf("schema_migrations has %d rows, want 1", rows)
	}
}

// withSearchPath returns dsn with search_path set to schema, for both URL
// and keyword/value connection strings.
func withSearchPath(dsn, schema string) string {
	if strings.Contains(dsn, "://") {
		sep := "?"
		if strings.Contains(dsn, "?") {
			sep = "&"
		}
		return dsn + sep + "search_path=" + schema
	}
	return dsn + " search_path=" + schema
}
