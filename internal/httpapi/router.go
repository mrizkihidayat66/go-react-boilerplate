// Package httpapi contains the HTTP layer: router, middleware and JSON
// handlers. Handlers are thin — they decode requests, call services, and
// map domain errors to HTTP status codes.
package httpapi

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/config"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/models"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/services"
)

// API wires the router with all middleware and routes. Every piece of
// per-instance configuration (environment, trusted proxies) lives here
// rather than in package globals, so constructing two APIs with different
// settings is safe — including in parallel tests.
type API struct {
	cfg      *config.Config
	users    *services.UserService
	authSvc  *services.AuthService
	validate *services.Validator
	proxies  proxyTrust
}

// NewAPI constructs the API. It parses cfg.TrustedProxies once, so an
// invalid entry is reported at startup rather than on the first request.
func NewAPI(cfg *config.Config, users *services.UserService, authSvc *services.AuthService, v *services.Validator) (*API, error) {
	proxies, err := newProxyTrust(cfg.TrustedProxies)
	if err != nil {
		return nil, err
	}
	return &API{cfg: cfg, users: users, authSvc: authSvc, validate: v, proxies: proxies}, nil
}

// Handler assembles the middleware stack and routes.
//
// Middleware order matters and reads bottom-up in code:
//  1. Recoverer     — turn panics into 500s, log stack traces
//  2. RequestLogger — structured per-request logs with request IDs
//  3. SecureHeaders — security-related response headers
//  4. BodyLimit     — cap request bodies (JSON APIs need little)
func (a *API) Handler() http.Handler {
	r := chi.NewRouter()

	r.Use(Recoverer)
	r.Use(a.RequestLogger)
	r.Use(a.SecureHeaders)
	r.Use(a.CSRFMiddleware)
	r.Use(BodyLimit(1 << 20)) // 1 MiB

	// Health endpoints (no auth, no rate limit).
	r.Get("/healthz", a.handleHealth)
	r.Get("/api/v1/health", a.handleHealth)

	// Authentication endpoints, rate-limited per IP.
	r.Group(func(r chi.Router) {
		r.Use(a.rateLimit(a.cfg.RateLimitPerMinute, time.Minute))
		r.Post("/api/v1/auth/login", a.handleLogin)
		r.Post("/api/v1/auth/register", a.handleRegister)
		r.Post("/api/v1/auth/logout", a.handleLogout)
	})

	// Authenticated endpoints.
	r.Group(func(r chi.Router) {
		r.Use(a.RequireAuth)
		r.Get("/api/v1/me", a.handleMe)
	})

	// Changing a password verifies the current one, so it is a password
	// guessing surface and gets the same per-IP budget as login.
	r.Group(func(r chi.Router) {
		r.Use(a.RequireAuth)
		r.Use(a.rateLimit(a.cfg.RateLimitPerMinute, time.Minute))
		r.Put("/api/v1/me/password", a.handleChangePassword)
	})

	// Admin-only user management.
	r.Group(func(r chi.Router) {
		r.Use(a.RequireAuth)
		r.Use(a.RequireAdmin)
		r.Get("/api/v1/users", a.handleListUsers)
		r.Post("/api/v1/users", a.handleCreateUser)
		r.Get("/api/v1/users/{id}", a.handleGetUser)
		r.Put("/api/v1/users/{id}", a.handleUpdateUser)
		r.Delete("/api/v1/users/{id}", a.handleDeleteUser)
	})

	// The SPA and static assets are served by webui.Server, mounted at
	// the root outside this router (see cmd/server and internal/webui).
	return r
}

// handleHealth reports liveness. It intentionally avoids touching the
// database so an overloaded database does not make the process appear
// dead to an orchestrator.
func (a *API) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"env":     a.cfg.Env,
		"version": Version,
	})
}

// Version is set at build time via -ldflags.
var Version = "dev"

// proxyTrust holds the CIDR ranges whose forwarding headers are honored.
// The zero value trusts no proxy, which is the safe default.
type proxyTrust struct {
	ranges []*net.IPNet
}

// newProxyTrust parses the TRUSTED_PROXIES entries.
//
// A bare IP becomes a host route of its own family: /32 for IPv4, /128
// for IPv6. Appending /32 to everything (the previous behaviour) parsed
// "::1" as "::/32" and "2001:db8::1" as "2001:db8::/32", silently
// trusting a huge IPv6 range.
func newProxyTrust(cidrs []string) (proxyTrust, error) {
	ranges := make([]*net.IPNet, 0, len(cidrs))
	for _, s := range cidrs {
		normalized, err := config.NormalizeHostCIDR(s)
		if err != nil {
			return proxyTrust{}, fmt.Errorf("httpapi: invalid proxy CIDR %q: %w", s, err)
		}
		_, network, err := net.ParseCIDR(normalized)
		if err != nil {
			return proxyTrust{}, fmt.Errorf("httpapi: invalid proxy CIDR %q: %w", s, err)
		}
		ranges = append(ranges, network)
	}
	return proxyTrust{ranges: ranges}, nil
}

// clientIP determines the client address for rate limiting. The
// X-Forwarded-For header is only honored when the direct peer (the
// proxy) is in the configured TRUSTED_PROXIES list — otherwise an
// attacker rotates the header for an unlimited rate-limit budget. The
// rightmost untrusted position is used: with a trusted proxy, that is
// the address the proxy itself saw, which the proxy's peers cannot
// spoof past it.
func (p proxyTrust) clientIP(r *http.Request) string {
	remoteHost, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		remoteHost = r.RemoteAddr
	}

	if !p.trusts(remoteHost) {
		return remoteHost
	}

	// Walk X-Forwarded-For from the right; the first address not coming
	// from a trusted proxy is the real client. If all are trusted
	// (internal forwarding chain), fall back to the leftmost entry.
	fwd := r.Header.Get("X-Forwarded-For")
	if fwd == "" {
		return remoteHost
	}
	parts := strings.Split(fwd, ",")
	for i := len(parts) - 1; i >= 0; i-- {
		ip := strings.TrimSpace(parts[i])
		if !p.trusts(ip) {
			return ip
		}
	}
	return strings.TrimSpace(parts[0])
}

// trusts reports whether ip matches the configured proxy ranges. With no
// configuration, nothing is trusted.
func (p proxyTrust) trusts(ip string) bool {
	if len(p.ranges) == 0 {
		return false
	}
	parsed := net.ParseIP(ip)
	if parsed == nil {
		return false
	}
	for _, cidr := range p.ranges {
		if cidr.Contains(parsed) {
			return true
		}
	}
	return false
}

// ctxKey namespaces context keys used by this package.
type ctxKey int

const ctxUser ctxKey = iota

// UserFromContext returns the authenticated user, if any.
func UserFromContext(ctx context.Context) (models.User, bool) {
	u, ok := ctx.Value(ctxUser).(models.User)
	return u, ok
}
