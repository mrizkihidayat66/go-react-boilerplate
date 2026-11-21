package config

import (
	"strings"
	"testing"
	"time"
)

func TestLoadDefaults(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("SESSION_SECRET", "")
	// Clear any real .env influence.
	t.Setenv("DB_DRIVER", "")
	t.Setenv("DB_PATH", "")

	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.Env != "development" {
		t.Errorf("env = %q", c.Env)
	}
	if c.Port != 8080 {
		t.Errorf("port = %d", c.Port)
	}
	if c.SessionTTL != 24*time.Hour {
		t.Errorf("session ttl = %v", c.SessionTTL)
	}
	if c.Addr() != ":8080" {
		t.Errorf("addr = %q", c.Addr())
	}
}

func TestLoadProductionRequiresSecret(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("SESSION_SECRET", "")

	_, err := Load()
	if err == nil {
		t.Fatal("expected error for missing SESSION_SECRET in production")
	}

	t.Setenv("SESSION_SECRET", "short")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for short SESSION_SECRET in production")
	}

	t.Setenv("SESSION_SECRET", "0123456789abcdef0123456789abcdef")
	c, err := Load()
	if err != nil {
		t.Fatalf("load with valid secret: %v", err)
	}
	if !c.IsProd() || c.IsDev() {
		t.Error("env flags wrong")
	}
}

func TestSecureCookies(t *testing.T) {
	// Default in development: not Secure.
	t.Setenv("APP_ENV", "development")
	t.Setenv("COOKIE_SECURE", "")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.SecureCookies() {
		t.Error("development default should not set Secure")
	}

	// Default in production: Secure.
	t.Setenv("APP_ENV", "production")
	t.Setenv("SESSION_SECRET", "0123456789abcdef0123456789abcdef")
	c, err = Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if !c.SecureCookies() {
		t.Error("production default should set Secure")
	}

	// Explicit override wins in both directions.
	t.Setenv("COOKIE_SECURE", "false")
	c, err = Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.SecureCookies() {
		t.Error("COOKIE_SECURE=false should disable Secure even in production")
	}

	t.Setenv("APP_ENV", "development")
	t.Setenv("COOKIE_SECURE", "true")
	c, err = Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if !c.SecureCookies() {
		t.Error("COOKIE_SECURE=true should enable Secure even in development")
	}
}

func TestLoadRejectsBadEnv(t *testing.T) {
	t.Setenv("APP_ENV", "staging")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for unknown APP_ENV")
	}
}

func TestLoadPostgresRequiresURL(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("DB_DRIVER", "postgres")
	t.Setenv("DATABASE_URL", "")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for missing DATABASE_URL with postgres")
	}
}

func TestNormalizeHostCIDR(t *testing.T) {
	cases := []struct {
		in, want string
	}{
		// IPv4 host routes stay /32.
		{"127.0.0.1", "127.0.0.1/32"},
		{"192.168.1.1", "192.168.1.1/32"},
		// IPv6 host routes must be /128. Appending /32 to "::1" used to
		// yield "::/32" — a range covering essentially the whole address
		// space, so any client's spoofed X-Forwarded-For was trusted.
		{"::1", "::1/128"},
		{"2001:db8::1", "2001:db8::1/128"},
		{"fe80::1", "fe80::1/128"},
		// An explicit prefix is kept as written.
		{"10.0.0.0/8", "10.0.0.0/8"},
		{"2001:db8::/32", "2001:db8::/32"},
		// Surrounding whitespace (from the CSV list) is trimmed.
		{"  ::1  ", "::1/128"},
	}
	for _, tc := range cases {
		got, err := NormalizeHostCIDR(tc.in)
		if err != nil {
			t.Errorf("NormalizeHostCIDR(%q) error: %v", tc.in, err)
			continue
		}
		if got != tc.want {
			t.Errorf("NormalizeHostCIDR(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}

	for _, bad := range []string{"not-an-ip", "::1/200", "10.0.0.0/33", ""} {
		if _, err := NormalizeHostCIDR(bad); err == nil {
			t.Errorf("NormalizeHostCIDR(%q) = nil error, want rejection", bad)
		}
	}
}

func TestLoadAcceptsIPv6TrustedProxy(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("TRUSTED_PROXIES", "::1, 10.0.0.0/8")
	if _, err := Load(); err != nil {
		t.Fatalf("load with IPv6 proxy: %v", err)
	}
}

func TestLoadRejectsCORSOrigins(t *testing.T) {
	// Cross-origin SPA hosting cannot authenticate (SameSite=Lax cookie,
	// credentials: 'same-origin' in the SPA), so a configured CORS_ORIGINS
	// is a deployment that would half-work. Refuse to start instead.
	t.Setenv("APP_ENV", "development")
	t.Setenv("CORS_ORIGINS", "https://app.example.com")
	_, err := Load()
	if err == nil {
		t.Fatal("expected CORS_ORIGINS to be rejected")
	}
	if !strings.Contains(err.Error(), "CORS_ORIGINS") {
		t.Fatalf("error should name CORS_ORIGINS, got: %v", err)
	}

	// Whitespace only is not a configuration.
	t.Setenv("CORS_ORIGINS", "   ")
	if _, err := Load(); err != nil {
		t.Fatalf("blank CORS_ORIGINS should be accepted: %v", err)
	}
}
