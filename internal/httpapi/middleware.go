package httpapi

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"runtime/debug"
	"strconv"
	"sync"
	"time"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/logging"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/models"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/services"
)

// ---- JSON helpers ----

// jsonErr is the API's error envelope: a message for humans and,
// optionally, field-level validation errors.
type jsonErr struct {
	Message string              `json:"message"`
	Errors  map[string][]string `json:"errors,omitempty"`
}

// writeJSON writes v as a JSON response with the given status.
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if v != nil {
		_ = json.NewEncoder(w).Encode(v)
	}
}

// writeError writes an error envelope. MapError decides the status; for
// domain errors the message is the error's own text (safe by
// construction), and only unexpected 5xx fall back to a generic message
// so internals never leak.
func writeError(w http.ResponseWriter, r *http.Request, err error) {
	status, validationFields := MapError(err)
	body := jsonErr{Message: messageForStatus(status)}
	switch {
	case errors.Is(err, services.ErrInvalidCredentials):
		body.Message = "Invalid email or password."
	case errors.Is(err, services.ErrEmailTaken):
		body.Message = "This email is already taken."
	case status < 500:
		// Other 4xx keep their generic message.
	}
	if validationFields != nil {
		body.Errors = validationFields
	}
	if status >= 500 {
		logging.FromContext(r.Context()).Error("request failed", "error", err)
	}
	writeJSON(w, status, body)
}

// messageForStatus gives a generic, non-leaking message per status class.
func messageForStatus(status int) string {
	switch status {
	case http.StatusBadRequest:
		return "Bad request."
	case http.StatusUnauthorized:
		return "Authentication required."
	case http.StatusForbidden:
		return "You do not have permission to do that."
	case http.StatusNotFound:
		return "Not found."
	case http.StatusConflict:
		return "The request conflicts with existing data."
	case http.StatusUnprocessableEntity:
		return "Validation failed."
	case http.StatusTooManyRequests:
		return "Too many requests. Try again in a minute."
	default:
		return "Something went wrong."
	}
}

// MapError translates a service error into an HTTP status code and,
// for validation errors, the field map to serialize.
func MapError(err error) (int, map[string][]string) {
	var ve *services.ValidationError
	switch {
	case errors.As(err, &ve):
		return http.StatusUnprocessableEntity, ve.Fields
	case errors.Is(err, services.ErrNotFound):
		return http.StatusNotFound, nil
	case errors.Is(err, services.ErrEmailTaken):
		return http.StatusConflict, nil
	case errors.Is(err, services.ErrInvalidCredentials):
		return http.StatusUnauthorized, nil
	case errors.Is(err, services.ErrUnauthorized):
		return http.StatusUnauthorized, nil
	case errors.Is(err, services.ErrForbidden):
		return http.StatusForbidden, nil
	default:
		return http.StatusInternalServerError, nil
	}
}

// decodeJSON decodes the request body into v. It enforces the JSON
// content type — cross-origin forms and text/plain simple requests are
// rejected, which (with DisallowUnknownFields) is part of the CSRF
// story for pre-auth endpoints — and rejects malformed or oversized
// bodies.
//
// A missing Content-Type is rejected exactly like a wrong one. It used
// to be skipped, which contradicted this comment: a cross-origin
// "simple" request with no content type (or one the browser fills in
// as text/plain) would have reached the decoder. The check is only
// meaningful if it is unconditional, so there is no path around it.
func decodeJSON(w http.ResponseWriter, r *http.Request, v any) error {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		return fmt.Errorf("content type must be application/json")
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return fmt.Errorf("invalid JSON body: %w", err)
	}
	return nil
}

// ---- Authentication middleware ----

// RequireAuth resolves the session cookie and stores the user and raw
// token in the request context. Unauthenticated requests receive a 401.
//
// It also keeps the browser's copy of the cookie in step with the
// server-side rolling expiry. Resolve pushes expires_at forward on
// activity, but the cookie was only ever written once, at login, with
// MaxAge = SessionTTL — so the browser dropped it 24h after login and a
// continuously active user was logged out mid-session. Every
// authenticated request therefore re-issues both auth cookies against
// the current server-side deadline, which is cheap (a header write) and
// cannot drift from the database.
func (a *API) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(SessionCookieName)
		if err != nil || cookie.Value == "" {
			writeError(w, r, services.ErrUnauthorized)
			return
		}
		session, user, err := a.authSvc.Resolve(r.Context(), cookie.Value)
		if err != nil {
			writeError(w, r, err)
			return
		}
		a.renewSessionCookies(w, cookie.Value, session.ExpiresAt)
		ctx := context.WithValue(r.Context(), ctxUser, user)
		ctx = context.WithValue(ctx, ctxSessionToken, session.ID)
		// The raw token is needed for logout; keep it under its own key.
		ctx = context.WithValue(ctx, ctxRawToken{}, cookie.Value)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// renewSessionCookies re-writes the session and CSRF cookies so the
// browser's copy expires exactly when the server-side session does,
// keeping the existing token. It mirrors the cookie attributes set at
// login (see handlers_auth.go), so a browser replaces its copy rather
// than holding two.
//
// Deriving MaxAge from expires_at rather than from SessionTTL is what
// makes the rolling window work: on every authenticated request the
// cookie is pushed to the current server deadline, so a continuously
// active user is never logged out by the browser, and an idle user's
// cookie lapses at the same instant the session does.
func (a *API) renewSessionCookies(w http.ResponseWriter, token string, expiresAt time.Time) {
	maxAge := int(time.Until(expiresAt).Seconds())
	if maxAge < 1 {
		// 0 would mean "no Max-Age attribute" (a session cookie), so
		// clamp to the smallest positive value instead.
		maxAge = 1
	}
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   a.cfg.SecureCookies(),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAge,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     "csrf_token",
		Value:    a.csrfTokenFor(token),
		Path:     "/",
		HttpOnly: false,
		Secure:   a.cfg.SecureCookies(),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAge,
	})
}

// ctxRawToken holds the raw session token for the current request.
type ctxRawToken struct{}

// RequireAdmin rejects non-admin users with 403. Must run after
// RequireAuth.
func (a *API) RequireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, ok := UserFromContext(r.Context())
		if !ok || user.Role != models.RoleAdmin {
			writeError(w, r, services.ErrForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ---- CSRF ----

// SessionCookieName is the session cookie's name.
const SessionCookieName = "session"

// CSRFMiddleware implements double-submit verification for state-changing
// requests when the client holds a session. Login and register are
// protected by cookie SameSite=Lax alone: they establish the session and
// cannot carry a pre-existing one, and a cross-site POST with Lax cookies
// never sends them. Once a session exists, every mutation must echo the
// csrf_token cookie in the X-CSRF-Token header, and that cookie must be
// the HMAC of the session cookie under the server secret (see
// csrfTokenFor) so an attacker cannot choose the csrf cookie value.
//
// Pre-auth mutations (login/register) are additionally covered by the
// JSON-only contract: decodeJSON requires Content-Type: application/json
// with no unknown fields, which a cross-origin form or simple request
// cannot produce — browsers force text/plain or
// application/x-www-form-urlencoded there, and the JSON content type
// triggers a CORS preflight the attacker's page cannot pass. This closes
// the login-CSRF window (forcing a victim into the attacker's account).
func (a *API) CSRFMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet || r.Method == http.MethodHead || r.Method == http.MethodOptions {
			next.ServeHTTP(w, r)
			return
		}
		// No session yet (pre-auth): nothing to forge a request with.
		if sessionCookie, err := r.Cookie(SessionCookieName); err != nil || sessionCookie.Value == "" {
			next.ServeHTTP(w, r)
			return
		}
		sessionCookie, _ := r.Cookie(SessionCookieName)
		csrfCookie, err := r.Cookie("csrf_token")
		if err != nil ||
			r.Header.Get("X-CSRF-Token") != csrfCookie.Value ||
			!a.isValidCSRF(csrfCookie.Value, sessionCookie.Value) {
			writeJSON(w, http.StatusForbidden, jsonErr{Message: "Invalid CSRF token."})
			return
		}
		next.ServeHTTP(w, r)
	})
}

// isValidCSRF checks that the token is the HMAC of the session token
// under the configured secret, in constant time.
func (a *API) isValidCSRF(token, sessionToken string) bool {
	expected := a.csrfTokenFor(sessionToken)
	return hmac.Equal([]byte(expected), []byte(token))
}

// ---- Rate limiting ----

// rateLimiter is a fixed-window per-IP limiter. It is deliberately
// in-memory and simple: a single-instance starter does not need a
// distributed limiter, and the interface (a middleware factory) leaves
// room to swap one in.
//
// Memory is bounded without ever scanning the whole map on the request
// path. Entries are recorded in insertion order, and every window is the
// same length, so that order is also expiry order: expired entries are
// dropped from the front, which costs amortised O(1) per request. A
// source rotating addresses cannot grow the map past maxVisitors — the
// oldest entry is evicted to make room.
type rateLimiter struct {
	mu       sync.Mutex
	visitors map[string]*visitor
	order    []rateEntry // insertion order; may hold superseded entries
	limit    int
	window   time.Duration
	max      int
}

// rateEntry ties an IP to the visitor value that was inserted with it,
// so a superseded entry can be recognised when the queue is drained.
type rateEntry struct {
	ip string
	v  *visitor
}

type visitor struct {
	count   int
	resetAt time.Time
}

// defaultMaxVisitors bounds the limiter's memory. It is far above the
// number of distinct clients a single-instance deployment serves within
// one window, so in practice only an address-rotating attacker reaches
// it.
const defaultMaxVisitors = 50_000

// RateLimit allows n requests per window per client IP. Excess requests
// receive 429 with a Retry-After header.
func RateLimit(n int, window time.Duration) func(http.Handler) http.Handler {
	return newRateLimit(n, window, defaultMaxVisitors)
}

// newRateLimit is RateLimit with an explicit map bound, for tests.
func newRateLimit(n int, window time.Duration, max int) func(http.Handler) http.Handler {
	rl := &rateLimiter{
		visitors: map[string]*visitor{},
		limit:    n,
		window:   window,
		max:      max,
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			allowed, retryAfter := rl.allow(clientIP(r), time.Now())
			if !allowed {
				// Round up: Retry-After is whole seconds, and reporting 0
				// invites an immediate retry that is still limited.
				secs := int((retryAfter + time.Second - 1) / time.Second)
				if secs < 1 {
					secs = 1
				}
				w.Header().Set("Retry-After", strconv.Itoa(secs))
				writeJSON(w, http.StatusTooManyRequests, jsonErr{Message: messageForStatus(http.StatusTooManyRequests)})
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// allow records one request from ip and reports whether it is within the
// limit. When it is not, retryAfter is the remaining time in the window.
func (rl *rateLimiter) allow(ip string, now time.Time) (bool, time.Duration) {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	rl.evictExpiredLocked(now)

	v, ok := rl.visitors[ip]
	// evictExpiredLocked removes expired visitors, so a live one is the
	// only thing left here; the resetAt test is a belt-and-braces guard in
	// case that invariant is ever broken, since trusting a stale window
	// would lock an IP out for good.
	if !ok || now.After(v.resetAt) {
		if rl.max > 0 && len(rl.visitors) >= rl.max {
			rl.evictOldestLocked()
		}
		v = &visitor{resetAt: now.Add(rl.window)}
		rl.visitors[ip] = v
		rl.order = append(rl.order, rateEntry{ip: ip, v: v})
	}
	v.count++
	return v.count <= rl.limit, v.resetAt.Sub(now)
}

// evictExpiredLocked drops expired visitors from the front of the
// insertion queue. Because every window is the same length, the head is
// always the earliest to expire: once a live entry is reached, nothing
// behind it has expired either, so the walk can stop.
func (rl *rateLimiter) evictExpiredLocked(now time.Time) {
	for len(rl.order) > 0 {
		e := rl.order[0]
		current, ok := rl.visitors[e.ip]
		if ok && current == e.v {
			if now.Before(e.v.resetAt) {
				return
			}
			delete(rl.visitors, e.ip)
		}
		// Either expired, or superseded by a later insertion of the same
		// IP — in both cases this queue entry is done with.
		rl.order = rl.order[1:]
	}
}

// evictOldestLocked makes room by dropping the oldest entries. Called
// only when the map is at its bound; the evicted visitors are live, so
// they lose their current count, which is the price of a hard memory
// bound.
func (rl *rateLimiter) evictOldestLocked() {
	for len(rl.visitors) >= rl.max && len(rl.order) > 0 {
		e := rl.order[0]
		rl.order = rl.order[1:]
		if current, ok := rl.visitors[e.ip]; ok && current == e.v {
			delete(rl.visitors, e.ip)
		}
	}
	if len(rl.visitors) >= rl.max {
		// Defensive: the queue should always cover the map. Reset rather
		// than risk unbounded growth if that invariant is ever broken.
		rl.visitors = map[string]*visitor{}
		rl.order = rl.order[:0]
	}
}

// ---- Platform middleware ----

// Recoverer converts panics into 500 responses and logs the stack.
func Recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				logging.FromContext(r.Context()).Error("panic recovered",
					"error", fmt.Sprint(rec), "stack", string(debug.Stack()))
				writeJSON(w, http.StatusInternalServerError, jsonErr{Message: "Something went wrong."})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// RequestLogger logs method, path, status, duration and request ID, and
// attaches a request-scoped logger to the context.
func RequestLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		reqID := newRequestID()

		logger := logging.FromContext(r.Context()).With("request_id", reqID)
		ctx := logging.WithLogger(r.Context(), logger)

		wrapped := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		wrapped.Header().Set("X-Request-Id", reqID)

		next.ServeHTTP(wrapped, r.WithContext(ctx))

		level := slog.LevelInfo
		if wrapped.status >= 500 {
			level = slog.LevelError
		}
		logger.Log(ctx, level, "request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", wrapped.status,
			"duration_ms", time.Since(start).Milliseconds(),
			"ip", clientIP(r),
		)
	})
}

// statusRecorder captures the response status for logging.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

// BodyLimit rejects request bodies larger than max bytes with 413.
//
// A declared Content-Length is checked directly. A chunked body has no
// declared length, so it is read up to max+1 bytes before the handler
// runs: an oversized one is then rejected with 413 instead of surfacing
// as a 400 from the JSON decoder part-way through the request. API
// bodies are small JSON documents, so buffering the (bounded) body is
// cheaper than the alternative of letting handlers discover the limit.
func BodyLimit(max int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.ContentLength > max {
				writeJSON(w, http.StatusRequestEntityTooLarge, jsonErr{Message: "Request body too large."})
				return
			}
			if r.ContentLength < 0 && r.Body != nil && r.Body != http.NoBody {
				body, err := io.ReadAll(io.LimitReader(r.Body, max+1))
				if err != nil {
					writeJSON(w, http.StatusBadRequest, jsonErr{Message: "Could not read request body."})
					return
				}
				if int64(len(body)) > max {
					writeJSON(w, http.StatusRequestEntityTooLarge, jsonErr{Message: "Request body too large."})
					return
				}
				r.Body = io.NopCloser(bytes.NewReader(body))
				r.ContentLength = int64(len(body))
			}
			next.ServeHTTP(w, r)
		})
	}
}

// newRequestID returns a short random ID for log correlation.
func newRequestID() string {
	// crypto/rand for unpredictability; 8 bytes is plenty for logs.
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "unknown"
	}
	return hex.EncodeToString(b)
}
