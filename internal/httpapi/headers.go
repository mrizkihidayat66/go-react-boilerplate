package httpapi

import (
	"net/http"
)

// SecureHeaders sets security-relevant response headers on every
// response. The CSP allows the SPA's own assets plus inline styles
// (Tailwind utilities are injected in style tags by Vite's dev overlay;
// production CSS is a single external file). HSTS is only sent in
// production, where HTTPS is expected. connect-src stays 'self' because
// the SPA is same-origin by design; see the CORS note below.
//
// It is a method so the middleware reads the API's own configuration
// instead of a package-level flag: two differently configured instances
// can coexist (and tests run in parallel without ordering constraints).
func (a *API) SecureHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Content-Security-Policy",
			"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "+
				"img-src 'self' data:; font-src 'self'; connect-src 'self'; "+
				"frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
		if a.cfg.IsProd() {
			h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		next.ServeHTTP(w, r)
	})
}

// There is deliberately no CORS middleware. The API is session-cookie
// authenticated with SameSite=Lax cookies and the SPA sends
// credentials: 'same-origin' (web/src/lib/http.ts), so a browser on a
// different origin never attaches the session cookie: login appears to
// succeed and every following request is a 401. Reflecting an origin
// with Access-Control-Allow-Credentials only made that broken
// deployment look configured. The API and SPA are therefore served from
// one origin (embedded, or the Vite dev proxy), and config.Load refuses
// to start when CORS_ORIGINS is set. See docs/deployment.md#hosting-the-spa.
