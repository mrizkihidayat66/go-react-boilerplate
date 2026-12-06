package services

import (
	"errors"
	"reflect"
	"strings"

	"github.com/go-playground/validator/v10"
)

// Validator is the request-DTO validator used across the API layer.
type Validator = validator.Validate

// NewValidator returns a validator using the project's tag conventions.
// Struct tags (validate:"required,email") live on request DTOs in the
// httpapi package; this is the Go counterpart of Laravel's Validator and
// intentionally keeps rules next to the data they check.
//
// The tag-name function makes every reported field the struct field's
// JSON name, so a 422 for changePasswordRequest says "new_password"
// rather than "newpassword" — the same key the frontend form maps back
// onto its input. Fields without a JSON tag fall back to the lowercased
// Go name.
func NewValidator() *Validator {
	v := validator.New()
	v.RegisterTagNameFunc(func(fld reflect.StructField) string {
		name := strings.SplitN(fld.Tag.Get("json"), ",", 2)[0]
		if name == "" || name == "-" {
			return strings.ToLower(fld.Name)
		}
		return name
	})
	// `max` counts runes, but bcrypt's limit is bytes: 40 "é" is 40 runes
	// and 80 bytes. Password DTOs use maxbytes=72 so an over-long
	// password is a 422 instead of failing inside bcrypt as a 500.
	// RegisterValidation only fails for an invalid or duplicate tag name.
	// "maxbytes" is a package constant on a freshly constructed validator,
	// so this cannot fail; if that ever changes, NewValidator should return
	// an error instead of ignoring it.
	_ = v.RegisterValidation("maxbytes", func(fl validator.FieldLevel) bool {
		return len(fl.Field().String()) <= maxPasswordBytes
	})
	return v
}

// FieldErrors converts go-playground validation failures into the
// map[string][]string shape the API returns. Field names come from the
// validator's tag-name function (see NewValidator), so they are the JSON
// names the client sent.
func FieldErrors(err error) map[string][]string {
	out := map[string][]string{}
	var ve validator.ValidationErrors
	if errors.As(err, &ve) {
		for _, fe := range ve {
			out[fe.Field()] = append(out[fe.Field()], messageForTag(fe))
		}
	}
	return out
}

// messageForTag renders a human-readable message for a validation error.
// The frontend re-validates with zod for instant feedback, but the server
// remains the source of truth; these messages match the frontend copy
// where practical.
func messageForTag(fe validator.FieldError) string {
	switch fe.Tag() {
	case "required":
		return "This field is required."
	case "email":
		return "Must be a valid email address."
	case "min":
		return "Must be at least " + fe.Param() + " characters."
	case "max":
		return "Must be at most " + fe.Param() + " characters."
	case "maxbytes":
		return "Must be at most " + fe.Param() + " bytes."
	case "oneof":
		return "Invalid value."
	default:
		return "Failed validation (" + fe.Tag() + ")."
	}
}

// maxPasswordBytes is bcrypt's input limit. It is a byte limit, not a
// rune limit: "é" is one rune and two bytes in UTF-8, so 40 accented
// characters fit the `max=72` tag and still make HashPassword fail.
const maxPasswordBytes = 72

// ValidatePasswordLength rejects a password bcrypt cannot hash, as a
// field error instead of the opaque error bcrypt returns (which the API
// would map to a 500). field is the JSON name to report, so the 422 keys
// agree with the DTO: "password" or "new_password".
func ValidatePasswordLength(field, password string) error {
	if len(password) > maxPasswordBytes {
		return &ValidationError{Fields: map[string][]string{
			field: {"Must be at most 72 bytes."},
		}}
	}
	return nil
}
