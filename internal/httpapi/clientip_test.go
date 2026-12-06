package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestClientIPIgnoresForwardedForByDefault(t *testing.T) {
	// No trusted proxies configured: the header must never be honored.
	proxies, err := newProxyTrust(nil)
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	r := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/", nil)
	r.RemoteAddr = "203.0.113.5:5555"
	r.Header.Set("X-Forwarded-For", "1.2.3.4")

	if got := proxies.clientIP(r); got != "203.0.113.5" {
		t.Fatalf("clientIP = %q, want the socket address 203.0.113.5", got)
	}
}

func TestClientIPHonorsForwardedForFromTrustedProxy(t *testing.T) {
	// Trusted: the local reverse proxy and an internal load balancer.
	proxies, err := newProxyTrust([]string{"127.0.0.1", "10.0.0.0/8"})
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	// Chain: client 203.0.113.5 → LB 10.1.2.3 (appended) → nginx on
	// 127.0.0.1 (appended) → app. RemoteAddr is the nginx peer.
	r := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:9000"
	r.Header.Set("X-Forwarded-For", "203.0.113.5, 10.1.2.3")

	if got := proxies.clientIP(r); got != "203.0.113.5" {
		t.Fatalf("clientIP = %q, want 203.0.113.5 (first untrusted hop from the right)", got)
	}
}

func TestClientIPStopsAtUntrustedHop(t *testing.T) {
	// Only the local nginx is trusted; the XFF claims an internal chain
	// the app does not know about. The rightmost untrusted entry wins —
	// the spoofed leftmost is ignored.
	proxies, err := newProxyTrust([]string{"127.0.0.1"})
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	r := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:9000"
	r.Header.Set("X-Forwarded-For", "6.6.6.6, 10.1.2.3")

	if got := proxies.clientIP(r); got != "10.1.2.3" {
		t.Fatalf("clientIP = %q, want 10.1.2.3 (untrusted hop, not the spoofed leftmost)", got)
	}
}

func TestClientIPAllTrustedFallsBackToLeftmost(t *testing.T) {
	proxies, err := newProxyTrust([]string{"10.0.0.0/8", "127.0.0.1/32"})
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	r := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/", nil)
	r.RemoteAddr = "10.1.2.3:9000"
	r.Header.Set("X-Forwarded-For", "10.9.9.9, 10.8.8.8")

	if got := proxies.clientIP(r); got != "10.9.9.9" {
		t.Fatalf("clientIP = %q, want leftmost 10.9.9.9", got)
	}
}

func TestNewProxyTrustRejectsGarbage(t *testing.T) {
	if _, err := newProxyTrust([]string{"not-a-cidr"}); err == nil {
		t.Fatal("expected error for invalid CIDR")
	}
	if _, err := newProxyTrust([]string{"10.0.0.0/8", "192.168.1.1"}); err != nil {
		t.Fatalf("single IP should be accepted: %v", err)
	}
}

func TestNewProxyTrustBareIPv6IsHostRoute(t *testing.T) {
	// A bare IPv6 address must become a /128, not "::/32". The old code
	// appended /32 to everything, so trusting "::1" also trusted
	// essentially every IPv6 address — and with it every spoofed
	// X-Forwarded-For.
	proxies, err := newProxyTrust([]string{"::1"})
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	if !proxies.trusts("::1") {
		t.Error("::1 should be trusted")
	}
	for _, ip := range []string{"::2", "2001:db8::1", "fe80::1", "::"} {
		if proxies.trusts(ip) {
			t.Errorf("%s must not be trusted by a bare ::1 entry", ip)
		}
	}

	// The host route is exactly one address wide.
	if len(proxies.ranges) != 1 {
		t.Fatalf("ranges = %d, want 1", len(proxies.ranges))
	}
	if ones, bits := proxies.ranges[0].Mask.Size(); ones != 128 || bits != 128 {
		t.Errorf("mask = /%d of %d bits, want /128", ones, bits)
	}
}

func TestNewProxyTrustBareIPv4IsStillHostRoute(t *testing.T) {
	proxies, err := newProxyTrust([]string{"192.168.1.1"})
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	if !proxies.trusts("192.168.1.1") {
		t.Error("192.168.1.1 should be trusted")
	}
	if proxies.trusts("192.168.1.2") {
		t.Error("192.168.1.2 must not be trusted by a bare-IP entry")
	}
	if ones, bits := proxies.ranges[0].Mask.Size(); ones != 32 || bits != 32 {
		t.Errorf("mask = /%d of %d bits, want /32", ones, bits)
	}
}

func TestClientIPTrustsIPv6ProxyChain(t *testing.T) {
	// Behind a local IPv6 proxy, the real client must still be resolved
	// from X-Forwarded-For.
	proxies, err := newProxyTrust([]string{"::1"})
	if err != nil {
		t.Fatalf("newProxyTrust: %v", err)
	}

	r := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/", nil)
	r.RemoteAddr = "[::1]:9000"
	r.Header.Set("X-Forwarded-For", "2001:db8::42")

	if got := proxies.clientIP(r); got != "2001:db8::42" {
		t.Fatalf("clientIP = %q, want 2001:db8::42", got)
	}
}
