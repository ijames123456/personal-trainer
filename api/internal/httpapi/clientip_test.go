package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strconv"
	"strings"
	"testing"
	"time"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/workout"
)

// proxyNet is the synthetic network of the trusted proxy in these tests.
var proxyNet = netip.MustParsePrefix("172.30.0.0/24")

// TestClientIP checks which address is believed. All addresses are from the
// ranges reserved for documentation.
func TestClientIP(t *testing.T) {
	cases := []struct {
		name      string
		peer      string
		forwarded []string
		want      string
	}{
		{"direct", "192.0.2.1:5000", nil, "192.0.2.1"},
		{"direct client cannot spoof", "192.0.2.1:5000", []string{"198.51.100.9"}, "192.0.2.1"},
		{"behind the proxy", "172.30.0.2:5000", []string{"192.0.2.1"}, "192.0.2.1"},
		{"leftmost entry is the client's own text", "172.30.0.2:5000", []string{"198.51.100.9, 192.0.2.1"}, "192.0.2.1"},
		{"several header lines", "172.30.0.2:5000", []string{"198.51.100.9", "192.0.2.1"}, "192.0.2.1"},
		{"two proxies", "172.30.0.2:5000", []string{"192.0.2.1, 172.30.0.3"}, "192.0.2.1"},
		{"only proxies", "172.30.0.2:5000", []string{"172.30.0.3"}, "172.30.0.2"},
		{"no header", "172.30.0.2:5000", nil, "172.30.0.2"},
		{"garbage", "172.30.0.2:5000", []string{"192.0.2.1, nonsense"}, "172.30.0.2"},
		{"ipv6 is cut to /64", "[2001:db8:1:2:3:4:5:6]:5000", nil, "2001:db8:1:2::/64"},
		{"ipv6 forwarded", "172.30.0.2:5000", []string{"2001:db8:1:2::9"}, "2001:db8:1:2::/64"},
		{"ipv4-mapped proxy", "[::ffff:172.30.0.2]:5000", []string{"192.0.2.1"}, "192.0.2.1"},
	}
	h := &handlers{Deps: Deps{TrustedProxies: []netip.Prefix{proxyNet}}}
	for _, c := range cases {
		r := httptest.NewRequest("GET", "/", nil)
		r.RemoteAddr = c.peer
		for _, v := range c.forwarded {
			r.Header.Add("X-Forwarded-For", v)
		}
		if got := h.clientIP(r); got != c.want {
			t.Errorf("%s: want %s, got %s", c.name, c.want, got)
		}
	}
}

// signInFrom tries a wrong password with a made-up X-Forwarded-For. handler is
// the API; forwarded is the header value. It returns the status.
func signInFrom(handler http.Handler, forwarded string) int {
	req := httptest.NewRequest("POST", "/auth/login", strings.NewReader(`{"username":"ann","password":"wrong password!"}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Forwarded-For", forwarded)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec.Code
}

// TestSpoofedHeaderDoesNotResetTheLimit checks that a direct client does not
// get fresh attempts by changing X-Forwarded-For.
func TestSpoofedHeaderDoesNotResetTheLimit(t *testing.T) {
	const attempts = 5
	deps := testDeps(workout.NewMemoryRepository())
	deps.Attempts = auth.NewLimiter(attempts, time.Minute, time.Now)
	h := NewHandler(deps, slog.New(slog.NewTextHandler(io.Discard, nil)))
	for i := range attempts {
		if got := signInFrom(h, "198.51.100."+strconv.Itoa(i+1)); got != http.StatusUnauthorized {
			t.Fatalf("attempt %d: want 401, got %d", i+1, got)
		}
	}
	if got := signInFrom(h, "198.51.100.200"); got != http.StatusTooManyRequests {
		t.Fatalf("want 429, got %d", got)
	}
}

// TestPlainCookieName checks that the "__Host-" prefix is dropped when the
// cookie is not Secure, because a browser would refuse it.
func TestPlainCookieName(t *testing.T) {
	deps := testDeps(workout.NewMemoryRepository())
	deps.SecureCookie = false
	h := NewHandler(deps, slog.New(slog.NewTextHandler(io.Discard, nil)))
	c := signUp(t, h, "ann")
	if c.Name != "session" || c.Secure {
		t.Fatalf("unexpected cookie name %q, secure %v", c.Name, c.Secure)
	}
}
