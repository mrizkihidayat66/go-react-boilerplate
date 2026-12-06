package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/config"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/services"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/testutil"
)

// newTestServer builds the full router against an in-memory database and
// returns a cookie-aware client. This exercises middleware, CSRF, cookies
// and handlers exactly as production would.
func newTestServer(t *testing.T) *testClient {
	t.Helper()
	db := testutil.NewDB(t)

	cfg := &config.Config{
		AppName:            "test",
		Env:                "test",
		Port:               0,
		BaseURL:            "http://test",
		DBDriver:           "sqlite",
		SessionSecret:      "test-secret-at-least-32-chars-long",
		SessionTTL:         time.Hour,
		RateLimitPerMinute: 10,
	}
	api, err := NewAPI(cfg, services.NewUserService(db), services.NewAuthService(db, cfg.SessionTTL), services.NewValidator())
	if err != nil {
		t.Fatalf("new api: %v", err)
	}

	srv := httptest.NewServer(api.Handler())
	t.Cleanup(srv.Close)

	return newTestClient(t, srv.URL)
}

// newTestClient returns an independent cookie-aware client for an
// existing test server — a second browser, so a test can hold two
// sessions at once.
func newTestClient(t *testing.T, base string) *testClient {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookie jar: %v", err)
	}
	return &testClient{t: t, base: base, client: &http.Client{Jar: jar}}
}

// testClient is a cookie-aware JSON client mirroring how the SPA talks to
// the API: it stores cookies and echoes the csrf_token cookie in the
// X-CSRF-Token header on mutations.
type testClient struct {
	t      *testing.T
	base   string
	client *http.Client
	// csrf holds the latest csrf_token cookie value.
	csrf string
}

// do sends a JSON request. When the client holds a csrf token it is
// echoed in the header (mirroring the SPA).
func (c *testClient) do(method, path string, body any) (*http.Response, map[string]any) {
	c.t.Helper()

	var req *http.Request
	var err error
	if body != nil {
		b, merr := json.Marshal(body)
		if merr != nil {
			c.t.Fatalf("marshal: %v", merr)
		}
		req, err = http.NewRequestWithContext(context.Background(), method, c.base+path, bytes.NewReader(b))
	} else {
		req, err = http.NewRequestWithContext(context.Background(), method, c.base+path, nil)
	}
	if err != nil {
		c.t.Fatalf("request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if c.csrf != "" {
		req.Header.Set("X-CSRF-Token", c.csrf)
	}

	resp, err := c.client.Do(req)
	if err != nil {
		c.t.Fatalf("do: %v", err)
	}
	// Close once the body has been consumed; callers inspect the status,
	// headers and cookies, never the body itself.
	defer func() { _ = resp.Body.Close() }()
	// Track csrf cookie across requests like a browser would.
	for _, cookie := range resp.Cookies() {
		if cookie.Name == "csrf_token" {
			c.csrf = cookie.Value
		}
	}
	var out map[string]any
	if resp.Body != nil {
		_ = json.NewDecoder(resp.Body).Decode(&out)
	}
	return resp, out
}

func TestHealthEndpoint(t *testing.T) {
	c := newTestServer(t)
	resp, body := c.do(http.MethodGet, "/api/v1/health", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d", resp.StatusCode)
	}
	if body["status"] != "ok" {
		t.Fatalf("body = %v", body)
	}
}

func TestRegisterLoginMeFlow(t *testing.T) {
	c := newTestServer(t)

	// Register (first user becomes admin).
	resp, body := c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("register status = %d body = %v", resp.StatusCode, body)
	}
	user := body["user"].(map[string]any)
	if user["role"] != "admin" {
		t.Fatalf("first user role = %v, want admin", user["role"])
	}

	// Me works with the session cookie.
	resp, body = c.do(http.MethodGet, "/api/v1/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me status = %d", resp.StatusCode)
	}
	user = body["user"].(map[string]any)
	if user["email"] != "ada@example.com" {
		t.Fatalf("me email = %v", user["email"])
	}

	// Logout clears the session.
	resp, _ = c.do(http.MethodPost, "/api/v1/auth/logout", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("logout status = %d", resp.StatusCode)
	}
	resp, _ = c.do(http.MethodGet, "/api/v1/me", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("me after logout = %d, want 401", resp.StatusCode)
	}
}

func TestLoginValidation(t *testing.T) {
	c := newTestServer(t)
	resp, body := c.do(http.MethodPost, "/api/v1/auth/login", map[string]any{
		"email": "not-an-email", "password": "",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d body = %v", resp.StatusCode, body)
	}
	errs, ok := body["errors"].(map[string]any)
	if !ok {
		t.Fatalf("no field errors: %v", body)
	}
	if _, ok := errs["email"]; !ok {
		t.Fatalf("expected email error, got %v", errs)
	}
}

func TestAdminRoutesRequireAuth(t *testing.T) {
	c := newTestServer(t)
	resp, _ := c.do(http.MethodGet, "/api/v1/users", nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated list = %d, want 401", resp.StatusCode)
	}
}

func TestUserCRUDAsAdmin(t *testing.T) {
	c := newTestServer(t)

	// Register admin.
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	// Create a user.
	resp, body := c.do(http.MethodPost, "/api/v1/users", map[string]any{
		"name": "Grace", "email": "grace@example.com", "password": "password123", "role": "user",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create status = %d body = %v", resp.StatusCode, body)
	}
	// Create returns the user object directly.
	user := body
	if user["email"] != "grace@example.com" {
		t.Fatalf("created user = %v", user)
	}

	// List.
	resp, body = c.do(http.MethodGet, "/api/v1/users?page=1&per_page=10", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list status = %d", resp.StatusCode)
	}
	if int(body["total"].(float64)) != 2 {
		t.Fatalf("total = %v, want 2", body["total"])
	}

	// Update.
	id := int(user["id"].(float64))
	resp, _ = c.do(http.MethodPut, fmt.Sprintf("/api/v1/users/%d", id), map[string]any{
		"name": "Grace Hopper",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update status = %d", resp.StatusCode)
	}

	// Get.
	resp, body = c.do(http.MethodGet, fmt.Sprintf("/api/v1/users/%d", id), nil)
	if resp.StatusCode != http.StatusOK || body["name"] != "Grace Hopper" {
		t.Fatalf("get after update: %d %v", resp.StatusCode, body)
	}

	// Delete.
	resp, _ = c.do(http.MethodDelete, fmt.Sprintf("/api/v1/users/%d", id), nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete status = %d", resp.StatusCode)
	}
	resp, _ = c.do(http.MethodGet, fmt.Sprintf("/api/v1/users/%d", id), nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("get after delete = %d, want 404", resp.StatusCode)
	}
}

func TestNonAdminForbidden(t *testing.T) {
	c := newTestServer(t)

	// First user = admin.
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	// Second user = plain user.
	resp, body := c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Grace", "email": "grace@example.com", "password": "password123",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("second register = %d %v", resp.StatusCode, body)
	}

	resp, _ = c.do(http.MethodGet, "/api/v1/users", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("non-admin list = %d, want 403", resp.StatusCode)
	}
}

func TestCSRFRequired(t *testing.T) {
	c := newTestServer(t)

	// Register to obtain cookies, then strip the CSRF token.
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	saved := c.csrf
	c.csrf = ""

	// Mutation without X-CSRF-Token header is rejected. The request must
	// still carry the session cookie (via the jar), only the header is
	// missing — that is the cross-site attacker's situation.
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, c.base+"/api/v1/auth/logout", strings.NewReader("{}"))
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	resp, err := c.client.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("mutation without CSRF = %d, want 403", resp.StatusCode)
	}

	// With the header it succeeds.
	c.csrf = saved
	resp2, _ := c.do(http.MethodPost, "/api/v1/auth/logout", nil)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("logout with CSRF = %d, want 200", resp2.StatusCode)
	}
}

func TestCSRFInvalidToken(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	c.csrf = "forged-token-value"
	resp, _ := c.do(http.MethodPost, "/api/v1/auth/logout", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("forged CSRF = %d, want 403", resp.StatusCode)
	}
}

func TestChangePasswordFlow(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	resp, body := c.do(http.MethodPut, "/api/v1/me/password", map[string]any{
		"current_password": "wrong", "new_password": "newpassword456",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("wrong current password = %d %v", resp.StatusCode, body)
	}

	resp, _ = c.do(http.MethodPut, "/api/v1/me/password", map[string]any{
		"current_password": "password123", "new_password": "newpassword456",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("change password = %d", resp.StatusCode)
	}

	// New password works.
	resp, _ = c.do(http.MethodPost, "/api/v1/auth/login", map[string]any{
		"email": "ada@example.com", "password": "newpassword456",
	})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("login with new password = %d", resp.StatusCode)
	}
}

func TestRateLimit(t *testing.T) {
	c := newTestServer(t)
	// 10 req/min limit: hammer login until 429.
	limited := false
	for i := 0; i < 15; i++ {
		resp, _ := c.do(http.MethodPost, "/api/v1/auth/login", map[string]any{
			"email": "x@example.com", "password": "wrong",
		})
		if resp.StatusCode == http.StatusTooManyRequests {
			limited = true
			break
		}
	}
	if !limited {
		t.Fatal("expected 429 after repeated auth attempts")
	}
}

func TestUnknownJSONFieldsRejected(t *testing.T) {
	c := newTestServer(t)
	resp, _ := c.do(http.MethodPost, "/api/v1/auth/login", map[string]any{
		"email": "a@example.com", "password": "x", "admin": true,
	})
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("unknown field = %d, want 400", resp.StatusCode)
	}
}

// TestNonASCIIPasswordIs422Not500 covers the rune-vs-byte mismatch: 40
// "é" is 40 runes (passes max=72) but 80 bytes, which bcrypt refuses.
// Before the fix that error was not a domain error and became a 500.
func TestNonASCIIPasswordIs422Not500(t *testing.T) {
	c := newTestServer(t)
	long := strings.Repeat("é", 40)

	resp, body := c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": long,
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("register status = %d body = %v, want 422", resp.StatusCode, body)
	}
	if _, ok := body["errors"].(map[string]any)["password"]; !ok {
		t.Fatalf("expected a password field error, got %v", body["errors"])
	}
}

// TestChangePasswordFieldNamesAreJSONNames covers the field-name bug:
// the 422 key was the lowercased Go identifier ("newpassword") instead
// of the JSON name the form uses ("new_password").
func TestChangePasswordFieldNamesAreJSONNames(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	// Too short: a validator (not service) error, which is the path that
	// used to lowercase the Go field name.
	resp, body := c.do(http.MethodPut, "/api/v1/me/password", map[string]any{
		"current_password": "password123", "new_password": "short",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d body = %v, want 422", resp.StatusCode, body)
	}
	errs, _ := body["errors"].(map[string]any)
	if _, ok := errs["new_password"]; !ok {
		t.Fatalf("expected new_password in %v", errs)
	}
	if _, ok := errs["newpassword"]; ok {
		t.Fatalf("lowercased Go field name leaked into the response: %v", errs)
	}

	// The service-level path (wrong current password) must use the same
	// key, so the frontend can map both onto the same input.
	resp, body = c.do(http.MethodPut, "/api/v1/me/password", map[string]any{
		"current_password": "wrong-password", "new_password": "newpassword456",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d body = %v, want 422", resp.StatusCode, body)
	}
	errs, _ = body["errors"].(map[string]any)
	if _, ok := errs["current_password"]; !ok {
		t.Fatalf("expected current_password in %v", errs)
	}
}

// TestWhitespaceNameRejected covers the trimmed-name rule at the HTTP
// layer: "  " passed min=2 and was stored as "".
func TestWhitespaceNameRejected(t *testing.T) {
	c := newTestServer(t)

	resp, body := c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "  ", "email": "ada@example.com", "password": "password123",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("register status = %d body = %v, want 422", resp.StatusCode, body)
	}
	if _, ok := body["errors"].(map[string]any)["name"]; !ok {
		t.Fatalf("expected a name field error, got %v", body["errors"])
	}
}

// TestPaginationOverflow covers the offset overflow: an absurd page used
// to return page 1 because the negative OFFSET was dropped.
func TestPaginationOverflow(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	// Overflowing int on 64-bit; Atoi reports ErrRange and saturates.
	resp, body := c.do(http.MethodGet, "/api/v1/users?page=9223372036854775807&per_page=10", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d body = %v", resp.StatusCode, body)
	}
	users, _ := body["users"].([]any)
	if len(users) != 0 {
		t.Fatalf("users on an overflowing page = %d, want 0", len(users))
	}

	// A non-numeric page falls back to the default first page.
	resp, body = c.do(http.MethodGet, "/api/v1/users?page=abc", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d body = %v", resp.StatusCode, body)
	}
	if body["page"].(float64) != 1 {
		t.Fatalf("page = %v, want 1", body["page"])
	}
}

// TestAdminPasswordResetRevokesSessionOverHTTP is the end-to-end version
// of the service test: an admin resets another user's password, and the
// victim's existing session cookie stops working.
func TestAdminPasswordResetRevokesSessionOverHTTP(t *testing.T) {
	admin := newTestServer(t)
	admin.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	_, body := admin.do(http.MethodPost, "/api/v1/users", map[string]any{
		"name": "Grace", "email": "grace@example.com", "password": "password123",
	})
	id := int(body["id"].(float64))

	// Grace logs in from a second client and holds a valid session.
	victim := newTestClient(t, admin.base)
	if resp, _ := victim.do(http.MethodPost, "/api/v1/auth/login", map[string]any{
		"email": "grace@example.com", "password": "password123",
	}); resp.StatusCode != http.StatusOK {
		t.Fatalf("victim login = %d", resp.StatusCode)
	}
	if resp, _ := victim.do(http.MethodGet, "/api/v1/me", nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("victim me before reset = %d", resp.StatusCode)
	}

	// Admin forces a reset.
	if resp, b := admin.do(http.MethodPut, fmt.Sprintf("/api/v1/users/%d", id), map[string]any{
		"password": "newpassword456",
	}); resp.StatusCode != http.StatusOK {
		t.Fatalf("admin reset = %d %v", resp.StatusCode, b)
	}

	if resp, _ := victim.do(http.MethodGet, "/api/v1/me", nil); resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("victim me after reset = %d, want 401", resp.StatusCode)
	}
}

// TestAdminCreateRejectsWhitespaceName and
// TestAdminUpdateRejectsWhitespaceName cover the admin routes, which share
// the trimmed-name rule with registration.
func TestAdminCreateRejectsWhitespaceName(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	resp, body := c.do(http.MethodPost, "/api/v1/users", map[string]any{
		"name": "  ", "email": "blank@example.com", "password": "password123",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("create status = %d body = %v, want 422", resp.StatusCode, body)
	}
	if _, ok := body["errors"].(map[string]any)["name"]; !ok {
		t.Fatalf("expected a name field error, got %v", body["errors"])
	}
}

func TestAdminUpdateRejectsWhitespaceName(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	_, body := c.do(http.MethodPost, "/api/v1/users", map[string]any{
		"name": "Grace", "email": "grace@example.com", "password": "password123",
	})
	id := int(body["id"].(float64))

	resp, body := c.do(http.MethodPut, fmt.Sprintf("/api/v1/users/%d", id), map[string]any{
		"name": " ",
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("update status = %d body = %v, want 422", resp.StatusCode, body)
	}
	if _, ok := body["errors"].(map[string]any)["name"]; !ok {
		t.Fatalf("expected a name field error, got %v", body["errors"])
	}
}

// TestAdminCreateRejectsOverlongPasswordBytes covers the same byte limit
// on the admin creation route.
func TestAdminCreateRejectsOverlongPasswordBytes(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	resp, body := c.do(http.MethodPost, "/api/v1/users", map[string]any{
		"name": "Grace", "email": "grace@example.com", "password": strings.Repeat("é", 40),
	})
	if resp.StatusCode != http.StatusUnprocessableEntity {
		t.Fatalf("create status = %d body = %v, want 422", resp.StatusCode, body)
	}
	if _, ok := body["errors"].(map[string]any)["password"]; !ok {
		t.Fatalf("expected a password field error, got %v", body["errors"])
	}
}

// TestDeleteOtherAdminStillAllowed guards the other side of the rule: an
// admin may still delete a different admin while a second one remains.
func TestDeleteOtherAdminStillAllowed(t *testing.T) {
	c := newTestServer(t)
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	_, body := c.do(http.MethodPost, "/api/v1/users", map[string]any{
		"name": "Grace", "email": "grace@example.com", "password": "password123", "role": "admin",
	})
	id := int(body["id"].(float64))

	resp, _ := c.do(http.MethodDelete, fmt.Sprintf("/api/v1/users/%d", id), nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("delete second admin = %d, want 204", resp.StatusCode)
	}
}
