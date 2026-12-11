package httpapi

import (
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strings"
)

// ipv6LimitBits is how much of an IPv6 address the rate limiter looks at. A
// home or phone connection is usually given a whole /64, so counting single
// addresses would give one attacker an endless supply of fresh keys.
const ipv6LimitBits = 64

// clientIP returns the rate-limit key of the sender of r: an IPv4 address, or
// the /64 of an IPv6 address. It is never logged.
//
// X-Forwarded-For is read only when the connection comes from a proxy in
// TrustedProxies, because any client can send that header. Each proxy appends
// the address it saw, so the list is read from the right and the first address
// that is not one of our proxies is the client. The left side is whatever the
// client chose to write. Anything unreadable falls back to the connection.
func (h *handlers) clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	peer, err := netip.ParseAddr(host)
	if err != nil {
		return host
	}
	if !h.trustedProxy(peer) {
		return limitKey(peer)
	}
	if client, ok := h.forwardedClient(r.Header.Values("X-Forwarded-For")); ok {
		return limitKey(client)
	}
	return limitKey(peer)
}

// forwardedClient returns the rightmost address of headers (every
// X-Forwarded-For line, in order) that is not a trusted proxy. ok is false when
// there is none or an entry on the way is not an address.
func (h *handlers) forwardedClient(headers []string) (client netip.Addr, ok bool) {
	entries := strings.Split(strings.Join(headers, ","), ",")
	for _, entry := range slices.Backward(entries) {
		addr, err := netip.ParseAddr(strings.TrimSpace(entry))
		if err != nil {
			return netip.Addr{}, false
		}
		if !h.trustedProxy(addr) {
			return addr, true
		}
	}
	return netip.Addr{}, false
}

// trustedProxy reports whether addr belongs to one of the TrustedProxies.
func (h *handlers) trustedProxy(addr netip.Addr) bool {
	// "::ffff:10.0.0.1" is the IPv4 address 10.0.0.1 seen on a dual-stack socket.
	plain := addr.Unmap()
	return slices.ContainsFunc(h.TrustedProxies, func(p netip.Prefix) bool { return p.Contains(plain) })
}

// limitKey returns the text the rate limiter counts for addr.
func limitKey(addr netip.Addr) string {
	addr = addr.Unmap()
	if addr.Is4() {
		return addr.String()
	}
	// Prefix cannot fail here: 64 is a valid length for an IPv6 address.
	prefix, _ := addr.Prefix(ipv6LimitBits)
	return prefix.String()
}
