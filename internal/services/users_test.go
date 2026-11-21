package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"gorm.io/gorm"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/models"
)

func TestFirstUserBecomesAdmin(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)

	u, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Ada", Email: "ada@example.com", Password: "password123", IsActive: true,
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if u.Role != models.RoleAdmin {
		t.Fatalf("first user role = %q, want admin", u.Role)
	}

	u2, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Grace", Email: "grace@example.com", Password: "password123", IsActive: true,
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if u2.Role != models.RoleUser {
		t.Fatalf("second user role = %q, want user", u2.Role)
	}
}

func TestCreateInactiveUser(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)

	// Regression: IsActive=false must be persisted as-is on Create. GORM
	// omits zero-valued fields that carry a `default:` tag, which once let
	// the column default (true) silently override an explicit false.
	u, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Dormant", Email: "dormant@example.com", Password: "password123", IsActive: false,
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if u.IsActive {
		t.Fatalf("returned user IsActive = true, want false")
	}

	// Re-read from the database to prove the stored value, not just the
	// in-memory struct, is false.
	got, err := svc.GetByID(context.Background(), u.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if got.IsActive {
		t.Fatalf("persisted IsActive = true, want false")
	}
}

func TestCreateDuplicateEmail(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)
	seedUser(t, db, "Ada", "ada@example.com", "password123")

	_, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Impostor", Email: "ada@example.com", Password: "password123", IsActive: true,
	})
	if !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("got %v, want ErrEmailTaken", err)
	}

	// Case-insensitive duplicate also rejected.
	_, err = svc.Create(context.Background(), CreateUserInput{
		Name: "Impostor", Email: "ADA@EXAMPLE.COM", Password: "password123", IsActive: true,
	})
	if !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("got %v, want ErrEmailTaken (case-insensitive)", err)
	}
}

func TestListSearchAndPagination(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)
	for _, name := range []string{"Ada", "Grace", "Linus", "Margaret"} {
		seedUser(t, db, name, name+"@example.com", "password123")
	}

	// All users, newest first.
	res, err := svc.List(context.Background(), ListQuery{Page: 1, PerPage: 10})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if res.Total != 4 {
		t.Fatalf("total = %d, want 4", res.Total)
	}
	if res.Users[0].Name != "Margaret" {
		t.Fatalf("first user = %q, want Margaret (newest first)", res.Users[0].Name)
	}

	// Search by email fragment.
	res, err = svc.List(context.Background(), ListQuery{Search: "grace"})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if res.Total != 1 || res.Users[0].Name != "Grace" {
		t.Fatalf("search result = %+v", res.Users)
	}

	// Pagination.
	res, err = svc.List(context.Background(), ListQuery{Page: 2, PerPage: 2})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(res.Users) != 2 || res.TotalPages != 2 {
		t.Fatalf("page 2 = %d users, totalPages = %d", len(res.Users), res.TotalPages)
	}
}

func TestUpdateGuards(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123") // admin (first)
	user := seedUser(t, db, "Grace", "grace@example.com", "password123")
	svc := NewUserService(db)

	// The only admin cannot demote themselves.
	_, err := svc.Update(context.Background(), admin.ID, admin.ID, UpdateUserInput{
		Role: rolePtr(models.RoleUser),
	})
	if !hasFieldError(err, "role") {
		t.Fatalf("self-demote as last admin: got %v, want role field error", err)
	}

	// Actor cannot deactivate themselves.
	_, err = svc.Update(context.Background(), admin.ID, admin.ID, UpdateUserInput{
		IsActive: boolPtr(false),
	})
	if !hasFieldError(err, "is_active") {
		t.Fatalf("self-deactivate: got %v, want is_active field error", err)
	}

	// Admin can update another user's role.
	updated, err := svc.Update(context.Background(), admin.ID, user.ID, UpdateUserInput{
		Name: strPtr("Grace Hopper"),
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if updated.Name != "Grace Hopper" {
		t.Fatalf("name = %q", updated.Name)
	}

	// Cannot delete yourself.
	err = svc.Delete(context.Background(), admin.ID, admin.ID)
	if !hasFieldError(err, "id") {
		t.Fatalf("self-delete: got %v, want id field error", err)
	}
}

func TestLastAdminProtection(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123")
	svc := NewUserService(db)

	// Admin promotes a second user, then demotes themselves — allowed
	// because another admin exists.
	second, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Grace", Email: "grace@example.com", Password: "password123",
		Role: models.RoleAdmin, IsActive: true,
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	_, err = svc.Update(context.Background(), admin.ID, admin.ID, UpdateUserInput{
		Role: rolePtr(models.RoleUser),
	})
	if err != nil {
		t.Fatalf("demote self with second admin: %v", err)
	}

	// Now Grace is the only admin; demoting her fails.
	_, err = svc.Update(context.Background(), second.ID, second.ID, UpdateUserInput{
		Role: rolePtr(models.RoleUser),
	})
	if !hasFieldError(err, "role") {
		t.Fatalf("last-admin demote: got %v, want role field error", err)
	}

	// Deleting the last active admin also fails. The actor must be a
	// different user: with actor == target the self-delete guard answers
	// first and the last-admin rule is never reached.
	err = svc.Delete(context.Background(), admin.ID, second.ID)
	if !hasFieldError(err, "id") {
		t.Fatalf("last-admin delete: got %v, want id field error", err)
	}
}

// TestDeleteLastAdminRefused pins the last-admin delete rule on its own.
// The actor is a different user from the target, so the self-delete guard
// cannot mask the result; before the guard was wired up this delete
// succeeded and left the system with no administrator.
func TestDeleteLastAdminRefused(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123") // first user: admin
	bystander := seedUser(t, db, "Grace", "grace@example.com", "password123")
	svc := NewUserService(db)

	err := svc.Delete(context.Background(), bystander.ID, admin.ID)
	if !hasFieldError(err, "id") {
		t.Fatalf("delete last active admin: got %v, want id field error", err)
	}
	if _, err := svc.GetByID(context.Background(), admin.ID); err != nil {
		t.Fatalf("last active admin was deleted: %v", err)
	}
}

// TestConcurrentAdminDeletesKeepOneAdmin covers the read-then-delete race:
// two admins deleting each other must not both succeed, or the system
// ends up with zero administrators.
func TestConcurrentAdminDeletesKeepOneAdmin(t *testing.T) {
	db := newFileTestDB(t)
	// Widen the check-then-write window on purpose. Without this the two
	// goroutines almost always finish in sequence and the test passes even
	// against the old read-then-delete code; with it, the old code lost
	// both admins in 20/20 rounds while the transactional version never
	// did. A sleep in a query hook is test-only instrumentation — the
	// production code is unchanged.
	db.Callback().Query().After("gorm:query").Register("test:slow_user_count", func(tx *gorm.DB) {
		if strings.Contains(strings.ToUpper(tx.Statement.SQL.String()), "COUNT(") {
			time.Sleep(150 * time.Millisecond)
		}
	})
	first := seedUser(t, db, "Ada", "ada@example.com", "password123")
	svc := NewUserService(db)
	second, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Grace", Email: "grace@example.com", Password: "password123",
		Role: models.RoleAdmin, IsActive: true,
	})
	if err != nil {
		t.Fatalf("create second admin: %v", err)
	}

	var start sync.WaitGroup
	start.Add(1)
	var done sync.WaitGroup
	for _, pair := range [][2]uint{{first.ID, second.ID}, {second.ID, first.ID}} {
		done.Add(1)
		go func(actor, target uint) {
			defer done.Done()
			start.Wait()
			// A failure (including a lock error) is acceptable; losing
			// both admins is not, and that is what the assertion below
			// checks.
			_ = svc.Delete(context.Background(), actor, target)
		}(pair[0], pair[1])
	}
	start.Done()
	done.Wait()

	var admins int64
	if err := db.Model(&models.User{}).
		Where("role = ? AND is_active = ?", models.RoleAdmin, true).
		Count(&admins).Error; err != nil {
		t.Fatalf("count admins: %v", err)
	}
	if admins < 1 {
		t.Fatalf("active admins after concurrent deletes = %d, want at least 1", admins)
	}
}

// TestConcurrentFirstRegistrationsCreateOneAdmin covers the bootstrap
// race: on an empty database, two registrations racing through the
// "first user becomes admin" rule must not both be promoted.
func TestConcurrentFirstRegistrationsCreateOneAdmin(t *testing.T) {
	db := newFileTestDB(t)
	svc := NewUserService(db)

	var start sync.WaitGroup
	start.Add(1)
	var done sync.WaitGroup
	for i, email := range []string{"ada@example.com", "grace@example.com"} {
		done.Add(1)
		go func(i int, email string) {
			defer done.Done()
			start.Wait()
			_, _ = svc.Create(context.Background(), CreateUserInput{
				Name: fmt.Sprintf("User %d", i), Email: email,
				Password: "password123", IsActive: true,
			})
		}(i, email)
	}
	start.Done()
	done.Wait()

	var admins int64
	if err := db.Model(&models.User{}).
		Where("role = ?", models.RoleAdmin).
		Count(&admins).Error; err != nil {
		t.Fatalf("count admins: %v", err)
	}
	if admins != 1 {
		t.Fatalf("admins after concurrent first registrations = %d, want exactly 1", admins)
	}
}

// TestAdminPasswordResetRevokesSessions proves an administrator-forced
// password reset invalidates sessions that were issued with the old
// password — otherwise a stolen session survives the reset.
func TestAdminPasswordResetRevokesSessions(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123") // first user: admin
	user := seedUser(t, db, "Grace", "grace@example.com", "password123")
	auth := NewAuthService(db, time.Hour)
	svc := NewUserService(db)

	token, _, err := auth.Login(context.Background(), "grace@example.com", "password123")
	if err != nil {
		t.Fatalf("login: %v", err)
	}

	_, err = svc.Update(context.Background(), admin.ID, user.ID, UpdateUserInput{
		Password: strPtr("newpassword456"),
	})
	if err != nil {
		t.Fatalf("admin password reset: %v", err)
	}

	if _, _, err := auth.Resolve(context.Background(), token); err != ErrUnauthorized {
		t.Fatalf("old session after admin reset: got %v, want ErrUnauthorized", err)
	}
	if _, _, err := auth.Login(context.Background(), "grace@example.com", "password123"); err != ErrInvalidCredentials {
		t.Fatalf("old password: got %v, want ErrInvalidCredentials", err)
	}
	if _, _, err := auth.Login(context.Background(), "grace@example.com", "newpassword456"); err != nil {
		t.Fatalf("new password login: %v", err)
	}
}

func TestDeleteUser(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123")
	user := seedUser(t, db, "Grace", "grace@example.com", "password123")
	svc := NewUserService(db)

	if err := svc.Delete(context.Background(), admin.ID, user.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, err := svc.GetByID(context.Background(), user.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("get after delete: got %v, want ErrNotFound", err)
	}
}

func TestUpdateEmailConflict(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123")
	user := seedUser(t, db, "Grace", "grace@example.com", "password123")
	svc := NewUserService(db)

	_, err := svc.Update(context.Background(), admin.ID, user.ID, UpdateUserInput{
		Email: strPtr("ada@example.com"),
	})
	if !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("got %v, want ErrEmailTaken", err)
	}
}

// --- helpers ---

func strPtr(s string) *string            { return &s }
func boolPtr(b bool) *bool               { return &b }
func rolePtr(r models.Role) *models.Role { return &r }

func hasFieldError(err error, field string) bool {
	var ve *ValidationError
	if !errors.As(err, &ve) {
		return false
	}
	_, ok := ve.Fields[field]
	return ok
}

// TestCreateRejectsWhitespaceOnlyName covers the gap between the DTO's
// min=2 rule and the trimmed value the service stores: "  " is two
// characters but an empty name.
func TestCreateRejectsWhitespaceOnlyName(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)

	_, err := svc.Create(context.Background(), CreateUserInput{
		Name: "  ", Email: "blank@example.com", Password: "password123", IsActive: true,
	})
	if !hasFieldError(err, "name") {
		t.Fatalf("whitespace-only name: got %v, want name field error", err)
	}
}

func TestUpdateRejectsWhitespaceOnlyName(t *testing.T) {
	db := newTestDB(t)
	admin := seedUser(t, db, "Ada", "ada@example.com", "password123")
	user := seedUser(t, db, "Grace", "grace@example.com", "password123")
	svc := NewUserService(db)

	_, err := svc.Update(context.Background(), admin.ID, user.ID, UpdateUserInput{
		Name: strPtr(" \t "),
	})
	if !hasFieldError(err, "name") {
		t.Fatalf("whitespace-only name: got %v, want name field error", err)
	}
}

// TestCreateRejectsOverlongPasswordBytes covers bcrypt's 72-BYTE limit.
// The DTO's max=72 counts runes, so 40 two-byte characters (80 bytes)
// used to pass validation and then fail inside bcrypt as a 500.
func TestCreateRejectsOverlongPasswordBytes(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)

	// 40 × "é" = 40 runes, 80 bytes.
	long := strings.Repeat("é", 40)
	if len([]rune(long)) > 72 {
		t.Fatalf("fixture is %d runes, expected under the rune limit", len([]rune(long)))
	}

	_, err := svc.Create(context.Background(), CreateUserInput{
		Name: "Ada", Email: "ada@example.com", Password: long, IsActive: true,
	})
	if !hasFieldError(err, "password") {
		t.Fatalf("overlong password: got %v, want password field error", err)
	}

	// The same bytes through an admin update must be rejected the same
	// way rather than reaching bcrypt.
	admin := seedUser(t, db, "Grace", "grace@example.com", "password123")
	_, err = svc.Update(context.Background(), admin.ID, admin.ID, UpdateUserInput{
		Password: strPtr(long),
	})
	if !hasFieldError(err, "password") {
		t.Fatalf("overlong password on update: got %v, want password field error", err)
	}
}

// TestListClampsPagination covers the offset overflow: (page-1)*per_page
// with a huge page goes negative, and GORM drops a non-positive OFFSET,
// so the request silently returned page 1.
func TestListClampsPagination(t *testing.T) {
	db := newTestDB(t)
	svc := NewUserService(db)
	for i := 0; i < 3; i++ {
		seedUser(t, db, fmt.Sprintf("User %d", i), fmt.Sprintf("u%d@example.com", i), "password123")
	}

	res, err := svc.List(context.Background(), ListQuery{Page: int(^uint(0) >> 1), PerPage: 10})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if res.Page > maxPage {
		t.Fatalf("page = %d, want it clamped to <= %d", res.Page, maxPage)
	}
	if len(res.Users) != 0 {
		t.Fatalf("users on an out-of-range page = %d, want 0", len(res.Users))
	}
}
