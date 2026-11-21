package services

import (
	"strings"
	"testing"
)

// TestFieldErrorsUsesJSONNames pins the 422 keys to the JSON field names
// the client sent. The lowercased Go identifier ("newpassword") is not a
// key the frontend form knows about, so its errors never reached the
// input they belonged to.
func TestFieldErrorsUsesJSONNames(t *testing.T) {
	type dto struct {
		CurrentPassword string `json:"current_password" validate:"required"`
		NewPassword     string `json:"new_password" validate:"required,min=8"`
		IsActive        bool   `json:"is_active"`
	}
	v := NewValidator()

	err := v.Struct(dto{})
	if err == nil {
		t.Fatal("expected a validation error")
	}
	fields := FieldErrors(err)
	for _, want := range []string{"current_password", "new_password"} {
		if _, ok := fields[want]; !ok {
			t.Fatalf("missing %q in %v", want, fields)
		}
	}
	for _, unwanted := range []string{"currentpassword", "newpassword"} {
		if _, ok := fields[unwanted]; ok {
			t.Fatalf("lowercased Go name %q leaked into %v", unwanted, fields)
		}
	}
}

// TestFieldErrorsFallsBackWithoutJSONTag covers structs that carry no
// json tag: the lowercased Go name is still the best available key.
func TestFieldErrorsFallsBackWithoutJSONTag(t *testing.T) {
	type dto struct {
		DisplayName string `validate:"required"`
	}
	fields := FieldErrors(NewValidator().Struct(dto{}))
	if _, ok := fields["displayname"]; !ok {
		t.Fatalf("expected displayname fallback, got %v", fields)
	}
}

// TestMaxBytesCountsBytesNotRunes covers the tag that replaced max=72 on
// password fields. 40 "é" is 40 runes — inside max=72 — but 80 bytes,
// which bcrypt rejects.
func TestMaxBytesCountsBytesNotRunes(t *testing.T) {
	type dto struct {
		Password string `json:"password" validate:"maxbytes=72"`
	}
	v := NewValidator()

	long := strings.Repeat("é", 40)
	if len([]rune(long)) > 72 || len(long) <= 72 {
		t.Fatalf("fixture must be <=72 runes and >72 bytes: %d runes, %d bytes",
			len([]rune(long)), len(long))
	}
	if err := v.Struct(dto{Password: long}); err == nil {
		t.Fatal("expected a validation error for an 80-byte password")
	}

	// 72 ASCII bytes is exactly at the limit and must pass.
	if err := v.Struct(dto{Password: strings.Repeat("a", 72)}); err != nil {
		t.Fatalf("72-byte password rejected: %v", err)
	}
}

// TestValidatePasswordLength mirrors the DTO tag at the service layer,
// where the same rule protects callers that bypass the HTTP validator.
func TestValidatePasswordLength(t *testing.T) {
	if err := ValidatePasswordLength("password", strings.Repeat("a", 72)); err != nil {
		t.Fatalf("72 bytes rejected: %v", err)
	}
	err := ValidatePasswordLength("password", strings.Repeat("é", 40))
	if !hasFieldError(err, "password") {
		t.Fatalf("80 bytes: got %v, want password field error", err)
	}
}
