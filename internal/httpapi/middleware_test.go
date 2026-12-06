package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"gorm.io/gorm"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/config"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/services"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/testutil"
)

// newTestServerWithConfig builds the full router with the given config
// against a fresh database, and returns the client plus the DB so tests
// can manipulate server-side state (e.g. age a session to trigger renewal).
func newTestServerWithConfig(t *testing.T, cfg *config.Config) (*testClient, *gorm.DB) {
	t.Helper()
	db := testutil.NewDB(t)
	api, err := NewAPI(cfg, services.NewUserService(db), services.NewAuthService(db, cfg.SessionTTL), services.NewValidator())
	if err != nil {
		t.Fatalf("new api: %v", err)
	}
	srv := httptest.NewServer(api.Handler())
	t.Cleanup(srv.Close)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookie jar: %v", err)
	}
	return &testClient{t: t, base: srv.URL, client: &http.Client{Jar: jar}}, db
}

func testConfig(ttl time.Duration, rateLimit int) *config.Config {
	return &config.Config{
		AppName:            "test",
		Env:                "test",
		Port:               0,
		BaseURL:            "http://test",
		DBDriver:           "sqlite",
		SessionSecret:      "test-secret-at-least-32-chars-long",
		SessionTTL:         ttl,
		RateLimitPerMinute: rateLimit,
	}
}

// cookieByName returns the named Set-Cookie from a response.
func cookieByName(resp *http.Response, name string) *http.Cookie {
	for _, c := range resp.Cookies() {
		if c.Name == name {
			return c
		}
	}
	return nil
}

// ---- Rolling session expiry ----

func TestAuthMiddlewareReissuesCookiesWithServerDeadline(t *testing.T) {
	ttl := 90 * time.Minute
	c, db := newTestServerWithConfig(t, testConfig(ttl, 10))

	resp, body := c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("register = %d %v", resp.StatusCode, body)
	}

	// Age the session: last_used_at old enough that Resolve renews, and
	// expires_at close enough that a stale cookie would expire well before
	// the server-side session. This is the state of a user who logged in
	// 23 hours ago and has been active since.
	now := time.Now().UTC()
	if err := db.Exec(`UPDATE sessions SET last_used_at = ?, expires_at = ?`,
		now.Add(-30*time.Minute), now.Add(5*time.Minute)).Error; err != nil {
		t.Fatalf("age session: %v", err)
	}

	resp, _ = c.do(http.MethodGet, "/api/v1/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me = %d", resp.StatusCode)
	}

	// The response must re-issue both cookies with a MaxAge that matches
	// the renewed server-side expiry (~ttl), not the old 5-minute one.
	session := cookieByName(resp, SessionCookieName)
	if session == nil {
		t.Fatal("session cookie was not re-issued by the auth middleware")
	}
	wantMin, wantMax := int(ttl.Seconds())-60, int(ttl.Seconds())+5
	if session.MaxAge < wantMin || session.MaxAge > wantMax {
		t.Errorf("re-issued session MaxAge = %d, want ~%d", session.MaxAge, int(ttl.Seconds()))
	}
	if session.Value == "" || !session.HttpOnly {
		t.Errorf("re-issued session cookie lost its value or HttpOnly: %+v", session)
	}

	csrf := cookieByName(resp, "csrf_token")
	if csrf == nil {
		t.Fatal("csrf_token cookie was not re-issued alongside the session")
	}
	if csrf.MaxAge < wantMin || csrf.MaxAge > wantMax {
		t.Errorf("re-issued csrf MaxAge = %d, want ~%d", csrf.MaxAge, int(ttl.Seconds()))
	}

	// The server-side deadline really did move forward.
	var expiresAt time.Time
	if err := db.Raw(`SELECT expires_at FROM sessions LIMIT 1`).Scan(&expiresAt).Error; err != nil {
		t.Fatalf("read expires_at: %v", err)
	}
	if time.Until(expiresAt) < ttl-time.Minute {
		t.Errorf("server expires_at = %v, want ~%v from now", expiresAt, ttl)
	}
}

func TestAuthMiddlewareCookieNeverOutlivesSession(t *testing.T) {
	ttl := 2 * time.Hour
	c, db := newTestServerWithConfig(t, testConfig(ttl, 10))
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	// A session near its deadline must hand the browser a short MaxAge,
	// so an idle user's cookie lapses with the session instead of
	// lingering for a full TTL.
	now := time.Now().UTC()
	if err := db.Exec(`UPDATE sessions SET last_used_at = ?, expires_at = ?`,
		now.Add(-2*time.Minute), now.Add(10*time.Minute)).Error; err != nil {
		t.Fatalf("age session: %v", err)
	}

	resp, _ := c.do(http.MethodGet, "/api/v1/me", nil)
	session := cookieByName(resp, SessionCookieName)
	if session == nil {
		t.Fatal("session cookie not re-issued")
	}
	if session.MaxAge > int((11 * time.Minute).Seconds()) {
		t.Errorf("MaxAge = %d exceeds the remaining session lifetime (~600s)", session.MaxAge)
	}
}

// ---- Rate limiter ----

func TestRateLimiterCountsAndResets(t *testing.T) {
	rl := &rateLimiter{visitors: map[string]*visitor{}, limit: 2, window: time.Minute, max: 100}
	t0 := time.Now()

	if ok, _ := rl.allow("1.2.3.4", t0); !ok {
		t.Fatal("first request should be allowed")
	}
	if ok, _ := rl.allow("1.2.3.4", t0.Add(time.Second)); !ok {
		t.Fatal("second request should be allowed")
	}
	ok, retry := rl.allow("1.2.3.4", t0.Add(2*time.Second))
	if ok {
		t.Fatal("third request should be limited")
	}
	if retry <= 0 || retry > time.Minute {
		t.Fatalf("retryAfter = %v, want within the window", retry)
	}

	// A new window starts a fresh count.
	if ok, _ := rl.allow("1.2.3.4", t0.Add(time.Minute+time.Second)); !ok {
		t.Fatal("request after the window should be allowed")
	}
}

func TestRateLimiterEvictsExpiredEntries(t *testing.T) {
	rl := &rateLimiter{visitors: map[string]*visitor{}, limit: 10, window: time.Minute, max: 100}
	t0 := time.Now()

	rl.allow("a", t0)
	rl.allow("b", t0)
	if len(rl.visitors) != 2 {
		t.Fatalf("visitors = %d, want 2", len(rl.visitors))
	}

	// Past the window, the old entries are dropped as the next request is
	// served — no full-map scan, just the head of the queue.
	rl.allow("c", t0.Add(2*time.Minute))
	if len(rl.visitors) != 1 {
		t.Fatalf("visitors after expiry = %d, want 1 (%v)", len(rl.visitors), rl.visitors)
	}
	if _, ok := rl.visitors["c"]; !ok {
		t.Fatal("the live entry was evicted instead of the expired ones")
	}
}

func TestRateLimiterBoundsMapSize(t *testing.T) {
	const bound = 8
	rl := &rateLimiter{visitors: map[string]*visitor{}, limit: 10, window: time.Hour, max: bound}
	t0 := time.Now()

	// An attacker rotating addresses must not grow the map without limit.
	for i := 0; i < 1000; i++ {
		rl.allow(strings.Repeat("x", i%7+1)+time.Duration(i).String(), t0)
		if len(rl.visitors) > bound {
			t.Fatalf("visitors = %d after %d distinct IPs, bound is %d", len(rl.visitors), i+1, bound)
		}
		if len(rl.order) > 2*bound+1 {
			t.Fatalf("queue = %d entries, expected to be drained with the map", len(rl.order))
		}
	}
}

func TestRateLimiterSurvivesIPReuse(t *testing.T) {
	// An IP that reappears after its window must get a fresh window rather
	// than inheriting the old one, and the superseded queue entry must not
	// delete the new one.
	rl := &rateLimiter{visitors: map[string]*visitor{}, limit: 1, window: time.Minute, max: 100}
	t0 := time.Now()

	rl.allow("a", t0) // count 1, limited from now on
	if ok, _ := rl.allow("a", t0.Add(time.Second)); ok {
		t.Fatal("second request inside the window should be limited")
	}
	if ok, _ := rl.allow("a", t0.Add(2*time.Minute)); !ok {
		t.Fatal("first request in a new window should be allowed")
	}
	// Advance again: the stale queue entry for the first window must not
	// remove the live visitor.
	rl.allow("a", t0.Add(2*time.Minute+time.Second))
	if _, ok := rl.visitors["a"]; !ok {
		t.Fatal("live visitor was dropped by a stale queue entry")
	}
}

func TestRateLimiterConcurrent(t *testing.T) {
	rl := &rateLimiter{visitors: map[string]*visitor{}, limit: 1000, window: time.Minute, max: 50}
	var wg sync.WaitGroup
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			ip := "10.0.0." + time.Duration(i%5).String()
			for j := 0; j < 200; j++ {
				rl.allow(ip, time.Now())
			}
		}(i)
	}
	wg.Wait()
	if len(rl.visitors) > 50 {
		t.Fatalf("visitors = %d exceeds the bound", len(rl.visitors))
	}
}

func TestPasswordChangeIsRateLimited(t *testing.T) {
	// The current-password check is a guessing surface; it must share the
	// credential-endpoint budget rather than being unlimited.
	c, _ := newTestServerWithConfig(t, testConfig(time.Hour, 2))
	c.do(http.MethodPost, "/api/v1/auth/register", map[string]any{
		"name": "Ada", "email": "ada@example.com", "password": "password123",
	})

	limited := false
	for i := 0; i < 6; i++ {
		resp, _ := c.do(http.MethodPut, "/api/v1/me/password", map[string]any{
			"current_password": "wrong", "new_password": "newpassword456",
		})
		if resp.StatusCode == http.StatusTooManyRequests {
			limited = true
			if resp.Header.Get("Retry-After") == "" {
				t.Error("429 without Retry-After")
			}
			break
		}
	}
	if !limited {
		t.Fatal("expected the password change route to be rate limited")
	}
}

// ---- decodeJSON ----

func TestDecodeJSONRequiresContentType(t *testing.T) {
	c, _ := newTestServerWithConfig(t, testConfig(time.Hour, 100))

	// No Content-Type at all: previously skipped the check entirely. A
	// cross-origin "simple" request can look exactly like this.
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, c.base+"/api/v1/auth/login",
		strings.NewReader(`{"email":"a@example.com","password":"x"}`))
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	req.Header.Del("Content-Type")
	resp, err := c.client.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("missing Content-Type = %d, want 400", resp.StatusCode)
	}

	// text/plain (what a cross-origin form produces) is still rejected.
	req, err = http.NewRequestWithContext(context.Background(), http.MethodPost, c.base+"/api/v1/auth/login",
		strings.NewReader(`{"email":"a@example.com","password":"x"}`))
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	req.Header.Set("Content-Type", "text/plain")
	resp, err = c.client.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("text/plain = %d, want 400", resp.StatusCode)
	}

	// The legitimate header, including parameters, is accepted.
	req, err = http.NewRequestWithContext(context.Background(), http.MethodPost, c.base+"/api/v1/auth/login",
		strings.NewReader(`{"email":"a@example.com","password":"x"}`))
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json; charset=utf-8")
	resp, err = c.client.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("application/json; charset=utf-8 = %d, want 401 (reached the handler)", resp.StatusCode)
	}
}

// ---- BodyLimit ----

func TestBodyLimitRejectsOversizedChunkedBody(t *testing.T) {
	var seen int64
	h := BodyLimit(16)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		seen = int64(len(b))
		w.WriteHeader(http.StatusOK)
	}))

	// ContentLength -1 is what a chunked upload looks like: there is no
	// declared size, so the middleware must measure the body itself.
	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/", bytes.NewReader(make([]byte, 64)))
	req.ContentLength = -1
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("chunked oversized body = %d, want 413", rec.Code)
	}
	if seen != 0 {
		t.Errorf("handler ran with %d bytes; it must not see an oversized body", seen)
	}

	// A body within the limit passes through intact.
	payload := []byte(`{"ok":true}`)
	req = httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/", bytes.NewReader(payload))
	req.ContentLength = -1
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("chunked body within limit = %d, want 200", rec.Code)
	}
	if seen != int64(len(payload)) {
		t.Errorf("handler saw %d bytes, want %d", seen, len(payload))
	}

	// A declared oversized Content-Length is still rejected up front.
	req = httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/", bytes.NewReader(make([]byte, 64)))
	req.ContentLength = 64
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("declared oversized body = %d, want 413", rec.Code)
	}
}

// TestDecodeJSONRoundTrip guards the JSON contract for a normal request.
func TestDecodeJSONRoundTrip(t *testing.T) {
	var v struct {
		A string `json:"a"`
	}
	w := httptest.NewRecorder()
	r := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/", strings.NewReader(`{"a":"b"}`))
	r.Header.Set("Content-Type", "application/json")
	if err := decodeJSON(w, r, &v); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if v.A != "b" {
		t.Fatalf("decoded %+v", v)
	}

	// Sanity: the envelope helper still produces JSON.
	w = httptest.NewRecorder()
	writeJSON(w, http.StatusTeapot, jsonErr{Message: "x"})
	var out map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatalf("body is not JSON: %v", err)
	}
}
