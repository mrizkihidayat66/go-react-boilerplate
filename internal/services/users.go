package services

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/models"
)

// Pagination bounds. The offset is (page-1)*per_page, so both are clamped
// before the multiplication: an unbounded page would overflow int and
// turn into a negative offset, which GORM silently drops — returning the
// first page instead of an empty one.
const (
	defaultPerPage = 20
	maxPerPage     = 100
	maxPage        = 1_000_000
)

// UserService implements user CRUD and query rules.
type UserService struct {
	db *gorm.DB
}

// NewUserService builds a UserService.
func NewUserService(db *gorm.DB) *UserService {
	return &UserService{db: db}
}

// CreateUserInput is the payload for creating a user.
type CreateUserInput struct {
	Name     string
	Email    string
	Password string
	Role     models.Role
	IsActive bool
}

// UpdateUserInput is the payload for updating a user. Pointer fields
// distinguish "absent" from "set to zero value".
type UpdateUserInput struct {
	Name     *string
	Email    *string
	Role     *models.Role
	IsActive *bool
	Password *string
}

// Create inserts a new user. The very first user in an empty database is
// promoted to admin so a fresh deployment has an administrator without a
// seed command; subsequent registrations are plain users.
//
// The count and the insert run in one transaction that takes the users
// write lock, so two concurrent registrations on a fresh deployment
// cannot both be promoted.
func (s *UserService) Create(ctx context.Context, in CreateUserInput) (models.User, error) {
	name := strings.TrimSpace(in.Name)
	if err := validateName(name); err != nil {
		return models.User{}, err
	}
	if err := ValidatePasswordLength("password", in.Password); err != nil {
		return models.User{}, err
	}

	email := strings.ToLower(strings.TrimSpace(in.Email))
	hash, err := HashPassword(in.Password)
	if err != nil {
		return models.User{}, err
	}

	role := in.Role
	if role == "" {
		role = models.RoleUser
	}

	u := models.User{
		Name:         name,
		Email:        email,
		PasswordHash: hash,
		Role:         role,
		IsActive:     in.IsActive,
	}

	// The common path (an existing deployment) is a plain insert. Only a
	// registration that sees an empty table takes the write lock, so the
	// bootstrap rule is serialized without putting a table lock in front
	// of every signup. The read happens outside the transaction: reading
	// inside it and only then taking the lock would force a lock upgrade,
	// which SQLite refuses and Postgres deadlock-detects.
	var existing int64
	if err := s.db.WithContext(ctx).Model(&models.User{}).Count(&existing).Error; err != nil {
		return models.User{}, err
	}
	bootstrap := existing == 0

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if bootstrap {
			// Another registration may have won the race between the
			// count above and this lock; re-count now that writes are
			// serialized.
			if err := lockUsers(tx); err != nil {
				return err
			}
			var count int64
			if err := tx.Model(&models.User{}).Count(&count).Error; err != nil {
				return err
			}
			if count == 0 {
				u.Role = models.RoleAdmin
			}
		}
		if err := tx.Create(&u).Error; err != nil {
			if isUniqueViolation(err) {
				return ErrEmailTaken
			}
			return err
		}
		return nil
	})
	if err != nil {
		return models.User{}, err
	}
	return u, nil
}

// GetByID fetches a single user.
func (s *UserService) GetByID(ctx context.Context, id uint) (models.User, error) {
	return getUser(s.db.WithContext(ctx), id)
}

// getUser fetches a single user through tx, mapping a missing row to
// ErrNotFound.
func getUser(tx *gorm.DB, id uint) (models.User, error) {
	var u models.User
	err := tx.First(&u, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return u, ErrNotFound
		}
		return u, err
	}
	return u, nil
}

// ListQuery describes filters and pagination for List.
type ListQuery struct {
	Search  string // matches name or email, case-insensitive
	Role    string // "", "user" or "admin"
	Page    int    // 1-based; clamped to [1, maxPage]
	PerPage int    // clamped to [1, maxPerPage]
}

// ListResult is a page of users plus pagination metadata.
type ListResult struct {
	Users      []models.User
	Total      int64
	Page       int
	PerPage    int
	TotalPages int
}

// List returns a filtered, paginated page of users ordered by newest
// first — the admin table's default view.
func (s *UserService) List(ctx context.Context, q ListQuery) (ListResult, error) {
	if q.Page < 1 {
		q.Page = 1
	}
	if q.Page > maxPage {
		q.Page = maxPage
	}
	if q.PerPage < 1 || q.PerPage > maxPerPage {
		q.PerPage = defaultPerPage
	}

	tx := s.db.WithContext(ctx).Model(&models.User{})
	if q.Search != "" {
		like := "%" + strings.ToLower(q.Search) + "%"
		tx = tx.Where("LOWER(name) LIKE ? OR LOWER(email) LIKE ?", like, like)
	}
	if q.Role == string(models.RoleUser) || q.Role == string(models.RoleAdmin) {
		tx = tx.Where("role = ?", q.Role)
	}

	var total int64
	if err := tx.Count(&total).Error; err != nil {
		return ListResult{}, err
	}

	var users []models.User
	err := tx.
		Order("id DESC").
		Limit(q.PerPage).
		Offset((q.Page - 1) * q.PerPage).
		Find(&users).Error
	if err != nil {
		return ListResult{}, err
	}

	totalPages := int(total) / q.PerPage
	if int(total)%q.PerPage > 0 {
		totalPages++
	}

	return ListResult{
		Users:      users,
		Total:      total,
		Page:       q.Page,
		PerPage:    q.PerPage,
		TotalPages: totalPages,
	}, nil
}

// Update applies a partial update. It enforces two safety rules:
//   - a user cannot deactivate themselves (lockout guard; self-demotion
//     is allowed but still guarded by the last-admin rule),
//   - the last active admin cannot be demoted or deactivated (keeps an
//     administrator reachable at all times).
//
// An admin-supplied password is a forced reset: every session of the
// target is deleted in the same transaction as the hash update, so a
// stolen session does not survive the reset.
func (s *UserService) Update(ctx context.Context, actorID, targetID uint, in UpdateUserInput) (models.User, error) {
	updates := map[string]any{}
	passwordChanged := false

	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if err := validateName(name); err != nil {
			return models.User{}, err
		}
		updates["name"] = name
	}
	if in.Email != nil {
		updates["email"] = strings.ToLower(strings.TrimSpace(*in.Email))
	}
	if in.Password != nil && *in.Password != "" {
		if err := ValidatePasswordLength("password", *in.Password); err != nil {
			return models.User{}, err
		}
		hash, err := HashPassword(*in.Password)
		if err != nil {
			return models.User{}, err
		}
		updates["password_hash"] = hash
		passwordChanged = true
	}

	// Role and activation changes can reduce the admin count, so they
	// read, check and write under the users write lock. The hash is
	// computed above, outside the transaction: bcrypt is deliberately
	// slow and must not hold the lock.
	guarded := in.Role != nil || in.IsActive != nil

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if guarded {
			if err := lockUsers(tx); err != nil {
				return err
			}
		}
		u, err := getUser(tx, targetID)
		if err != nil {
			return err
		}

		if in.Role != nil {
			// Self-demotion is allowed but still guarded by the
			// last-admin rule: an admin may demote themselves only if
			// another active admin remains.
			if *in.Role != models.RoleAdmin {
				if err := ensureAnotherActiveAdmin(tx, u, "role", "Cannot demote or deactivate the last active admin."); err != nil {
					return err
				}
			}
			updates["role"] = *in.Role
		}
		if in.IsActive != nil {
			if actorID == targetID && !*in.IsActive {
				return &ValidationError{Fields: map[string][]string{
					"is_active": {"You cannot deactivate your own account."},
				}}
			}
			if !*in.IsActive {
				if err := ensureAnotherActiveAdmin(tx, u, "role", "Cannot demote or deactivate the last active admin."); err != nil {
					return err
				}
			}
			updates["is_active"] = *in.IsActive
		}

		if len(updates) == 0 {
			return nil
		}
		updates["updated_at"] = time.Now().UTC()

		if err := tx.Model(&models.User{}).Where("id = ?", targetID).Updates(updates).Error; err != nil {
			if isUniqueViolation(err) {
				return ErrEmailTaken
			}
			return err
		}
		if passwordChanged {
			if err := tx.Where("user_id = ?", targetID).Delete(&models.Session{}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return models.User{}, err
	}
	return s.GetByID(ctx, targetID)
}

// Delete removes a user and their sessions (cascade). Self-deletion is
// refused, and the last active admin cannot be deleted.
//
// The check and the delete run in one transaction under the users write
// lock: two admins deleting each other concurrently cannot both pass the
// count and leave the system with no administrator.
func (s *UserService) Delete(ctx context.Context, actorID, targetID uint) error {
	if actorID == targetID {
		return &ValidationError{Fields: map[string][]string{
			"id": {"You cannot delete your own account."},
		}}
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := lockUsers(tx); err != nil {
			return err
		}
		u, err := getUser(tx, targetID)
		if err != nil {
			return err
		}
		if err := ensureAnotherActiveAdmin(tx, u, "id", "Cannot delete the last active admin."); err != nil {
			return err
		}
		return tx.Delete(&models.User{}, targetID).Error
	})
}

// ensureAnotherActiveAdmin returns a field error when target is an active
// admin and no other active admin remains. Callers must hold the users
// write lock so the count cannot change between the check and the write.
func ensureAnotherActiveAdmin(tx *gorm.DB, target models.User, field, message string) error {
	if target.Role != models.RoleAdmin || !target.IsActive {
		return nil
	}
	var admins int64
	if err := tx.Model(&models.User{}).
		Where("role = ? AND is_active = ?", models.RoleAdmin, true).
		Count(&admins).Error; err != nil {
		return err
	}
	if admins <= 1 {
		return &ValidationError{Fields: map[string][]string{field: {message}}}
	}
	return nil
}

// lockUsers serializes writers on the users table for the rest of tx.
// The last-admin and first-user rules read a count and then write, which
// is only safe if no other writer can slip in between; both PostgreSQL
// and SQLite need a different primitive for that.
func lockUsers(tx *gorm.DB) error {
	if tx.Dialector.Name() == "postgres" {
		// Conflicts with the ROW EXCLUSIVE lock an INSERT/UPDATE/DELETE
		// takes, so concurrent writers queue behind it.
		return tx.Exec("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE").Error
	}
	// SQLite exposes no table lock to SQL, but any write statement takes
	// the database write lock — even one that matches no rows. A second
	// writer then waits (busy_timeout) or fails with SQLITE_BUSY, which
	// is a clean error rather than a lost admin.
	return tx.Exec("UPDATE users SET id = id WHERE 0").Error
}

// validateName enforces the DTO's name rule on the trimmed value. The
// request validator sees the raw string, so "  " would otherwise pass
// min=2 and be stored as "".
func validateName(name string) error {
	if utf8.RuneCountInString(name) < 2 {
		return &ValidationError{Fields: map[string][]string{
			"name": {"Must be at least 2 characters."},
		}}
	}
	return nil
}

// isUniqueViolation reports whether err is a unique-constraint failure
// for the users.email column.
func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	// SQLite and PostgreSQL phrasing; the glebarez driver surfaces the
	// constraint name for both.
	return strings.Contains(msg, "UNIQUE constraint failed: users.email") ||
		strings.Contains(msg, "users_email") ||
		strings.Contains(msg, "duplicate key value violates unique constraint") ||
		strings.Contains(msg, "idx_users_email")
}
