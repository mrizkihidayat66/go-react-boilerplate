// Package config loads application configuration from environment
// variables, with a .env file supported for local development.
package config

import (
	"fmt"
	"log/slog"
	"net"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// Config holds all application configuration. Each field's comment names
// the environment variable that sets it; everything has a sensible default
// so the binary runs out of the box with SQLite.
type Config struct {
	// App
	AppName string // APP_NAME
	Env     string // APP_ENV: development | production | test

	// HTTP server
	Host string // HOST
	Port int    // PORT

	// Base URL of the application as seen by browsers. Currently unused
	// by the code — present as a configuration placeholder for features
	// that need absolute URLs (email links, OAuth callbacks, etc.). Set
	// it when deploying behind a reverse proxy.
	BaseURL string // BASE_URL

	// Database: "sqlite" (default) or "postgres". Both drivers are built
	// into the binary; switching is configuration only.
	DBDriver string // DB_DRIVER
	// SQLite file path (DB_PATH) or Postgres DSN (DATABASE_URL, required
	// when DB_DRIVER=postgres).
	DBPath      string
	DatabaseURL string
	DBMaxOpen   int  // DB_MAX_OPEN — SQLite wants few writers
	DBMaxIdle   int  // DB_MAX_IDLE
	AutoMigrate bool // DB_AUTO_MIGRATE: run embedded migrations on boot

	// Authentication
	SessionSecret string // SESSION_SECRET — signs CSRF tokens; required in production
	// How long a login session lasts. Renewed on activity (rolling
	// window): the server pushes expires_at forward and the auth
	// middleware re-issues the cookie to match, so this is the idle
	// timeout, not an absolute session lifetime.
	SessionTTL time.Duration // SESSION_TTL

	// CookieSecure (COOKIE_SECURE) overrides the Secure attribute on the
	// auth cookies. When unset the default is derived from the environment:
	// true in production, false otherwise. Leave it unset in production —
	// browsers reach the app over HTTPS (directly or via a TLS-terminating
	// proxy), so the flag is correct as-is. Set it to false only to review
	// a production build over plain HTTP (e.g. a local VM at an IP address,
	// where browsers refuse Secure cookies).
	CookieSecure *bool

	// Logging
	LogLevel string // LOG_LEVEL: debug | info | warn | error
	LogJSON  bool   // LOG_JSON

	// RateLimitPerMinute caps requests per IP on the credential
	// endpoints (login/register/logout and the password change).
	// Default 10; tests raise it.
	RateLimitPerMinute int // AUTH_RATE_LIMIT

	// TrustedProxies (TRUSTED_PROXIES): comma-separated CIDR ranges or
	// single IPs of reverse proxies whose X-Forwarded-For header is
	// honored when determining the client IP for rate limiting. Empty
	// (the default) means the direct socket address is always used —
	// the safe choice when not behind a proxy, since a spoofable
	// X-Forwarded-For would grant an attacker an unlimited rate-limit
	// budget. Set to e.g. "127.0.0.1/32, 10.0.0.0/8" behind nginx.
	TrustedProxies []string
}

// IsDev reports whether the app runs in development mode.
func (c *Config) IsDev() bool { return c.Env == "development" }

// IsProd reports whether the app runs in production mode.
func (c *Config) IsProd() bool { return c.Env == "production" }

// SecureCookies reports whether auth cookies should carry the Secure
// attribute. An explicit COOKIE_SECURE wins; otherwise it defaults to
// production mode (see the CookieSecure field).
func (c *Config) SecureCookies() bool {
	if c.CookieSecure != nil {
		return *c.CookieSecure
	}
	return c.IsProd()
}

// Addr returns the listen address, e.g. ":8080".
func (c *Config) Addr() string {
	if c.Host == "" {
		return fmt.Sprintf(":%d", c.Port)
	}
	return fmt.Sprintf("%s:%d", c.Host, c.Port)
}

// DSN returns the data-source name for the configured database driver:
// DB_PATH for SQLite (a file path), DATABASE_URL for Postgres (a libpq
// connection URL or keyword string). The database package adds the SQLite
// pragmas (WAL, foreign keys, busy timeout) when it opens the connection.
func (c *Config) DSN() string {
	if c.DBDriver == "postgres" {
		return c.DatabaseURL
	}
	return c.DBPath
}

// Load reads configuration from the environment (.env is loaded first if
// present) and returns a validated Config. In production it requires
// SESSION_SECRET to be set.
func Load() (*Config, error) {
	// godotenv silently ignores a missing .env file, which is what we
	// want: production deployments use real environment variables.
	_ = godotenv.Load()

	c := &Config{
		AppName:            envOr("APP_NAME", "go-react-boilerplate"),
		Env:                envOr("APP_ENV", "development"),
		Host:               os.Getenv("HOST"),
		Port:               envInt("PORT", 8080),
		BaseURL:            strings.TrimRight(envOr("BASE_URL", "http://localhost:8080"), "/"),
		DBDriver:           strings.ToLower(envOr("DB_DRIVER", "sqlite")),
		DBPath:             envOr("DB_PATH", "data/app.db"),
		DatabaseURL:        os.Getenv("DATABASE_URL"),
		DBMaxOpen:          envInt("DB_MAX_OPEN", 5),
		DBMaxIdle:          envInt("DB_MAX_IDLE", 5),
		AutoMigrate:        envBool("DB_AUTO_MIGRATE", true),
		SessionSecret:      os.Getenv("SESSION_SECRET"),
		SessionTTL:         24 * time.Hour,
		CookieSecure:       envBoolPtr("COOKIE_SECURE"),
		LogLevel:           envOr("LOG_LEVEL", "info"),
		LogJSON:            envBool("LOG_JSON", false),
		RateLimitPerMinute: envInt("AUTH_RATE_LIMIT", 10),
	}
	if raw := os.Getenv("SESSION_TTL"); raw != "" {
		d, err := time.ParseDuration(raw)
		if err != nil {
			return nil, fmt.Errorf("config: invalid SESSION_TTL %q: %w", raw, err)
		}
		c.SessionTTL = d
	}
	c.TrustedProxies = splitCSV(os.Getenv("TRUSTED_PROXIES"))

	if err := validateCIDRs(c.TrustedProxies); err != nil {
		return nil, err
	}

	// Cross-origin SPA hosting is deliberately unsupported. The session
	// cookie is SameSite=Lax and the SPA sends credentials: 'same-origin',
	// so a browser on another origin never attaches the cookie: login
	// appears to succeed and every later request is a 401. The CORS
	// middleware that used to allow this made the deployment look
	// configured while it could never authenticate. Failing at boot beats
	// a deployment that silently half-works — see
	// docs/deployment.md#hosting-the-spa.
	if raw := os.Getenv("CORS_ORIGINS"); strings.TrimSpace(raw) != "" {
		return nil, fmt.Errorf(
			"config: CORS_ORIGINS is set but cross-origin SPA hosting is not supported " +
				"(the session cookie is SameSite=Lax, so a separate origin cannot carry the session); " +
				"serve the SPA from the same origin as the API and unset CORS_ORIGINS " +
				"(see docs/deployment.md#hosting-the-spa)")
	}

	return c, c.Validate()
}

// NormalizeHostCIDR turns a TRUSTED_PROXIES entry into a CIDR string.
// Entries that already carry a prefix are validated and returned as-is;
// a bare IP gets a host prefix of the right family — /32 for IPv4 and
// /128 for IPv6. Appending /32 unconditionally (the previous behaviour)
// turned "::1" into "::/32" and "2001:db8::1" into "2001:db8::/32", so a
// single proxy address silently trusted a whole IPv6 range.
func NormalizeHostCIDR(s string) (string, error) {
	s = strings.TrimSpace(s)
	if strings.Contains(s, "/") {
		if _, _, err := net.ParseCIDR(s); err != nil {
			return "", err
		}
		return s, nil
	}
	ip := net.ParseIP(s)
	if ip == nil {
		return "", fmt.Errorf("not an IP address or CIDR")
	}
	if v4 := ip.To4(); v4 != nil {
		return v4.String() + "/32", nil
	}
	return ip.String() + "/128", nil
}

// validateCIDRs checks that every TRUSTED_PROXIES entry parses as a CIDR
// or single IP, so misconfiguration fails fast at boot.
func validateCIDRs(cidrs []string) error {
	for _, s := range cidrs {
		if _, err := NormalizeHostCIDR(s); err != nil {
			return fmt.Errorf("config: invalid TRUSTED_PROXIES entry %q: %w", s, err)
		}
	}
	return nil
}

// Validate enforces production requirements.
func (c *Config) Validate() error {
	switch c.Env {
	case "development", "production", "test":
	default:
		return fmt.Errorf("config: APP_ENV must be development, production or test, got %q", c.Env)
	}
	if c.Port < 1 || c.Port > 65535 {
		return fmt.Errorf("config: PORT must be between 1 and 65535, got %d", c.Port)
	}
	if c.DBDriver != "sqlite" && c.DBDriver != "postgres" {
		return fmt.Errorf("config: DB_DRIVER must be sqlite or postgres, got %q", c.DBDriver)
	}
	if c.DBDriver == "postgres" && c.DatabaseURL == "" {
		return fmt.Errorf("config: DATABASE_URL is required when DB_DRIVER=postgres")
	}
	if c.IsProd() {
		if c.SessionSecret == "" {
			return fmt.Errorf("config: SESSION_SECRET is required in production (generate with: openssl rand -hex 32)")
		}
		if len(c.SessionSecret) < 32 {
			return fmt.Errorf("config: SESSION_SECRET must be at least 32 characters in production")
		}
	}
	return nil
}

// ParseLogLevel translates the LOG_LEVEL string into a slog.Level.
func (c *Config) ParseLogLevel() slog.Level {
	switch strings.ToLower(c.LogLevel) {
	case "debug":
		return slog.LevelDebug
	case "warn":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		n, err := strconv.Atoi(v)
		if err == nil {
			return n
		}
	}
	return def
}

func envBool(key string, def bool) bool {
	if v := os.Getenv(key); v != "" {
		b, err := strconv.ParseBool(v)
		if err == nil {
			return b
		}
	}
	return def
}

// envBoolPtr parses a boolean env var, returning nil when unset so callers
// can distinguish "not configured" from an explicit false.
func envBoolPtr(key string) *bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return &b
		}
	}
	return nil
}

func splitCSV(s string) []string {
	if s == "" {
		return nil
	}
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}
