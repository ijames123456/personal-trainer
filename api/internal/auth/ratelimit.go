package auth

import (
	"maps"
	"sync"
	"time"
)

// Limiter allows at most max attempts per key in each window. It lives in
// memory: a restart forgets it, and two server instances would not share it.
type Limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	now    func() time.Time
	counts map[string]attempts
}

// attempts is the count of one key since start.
type attempts struct {
	start time.Time
	n     int
}

// NewLimiter returns a Limiter. max is the number of attempts per window and
// now is the clock.
func NewLimiter(max int, window time.Duration, now func() time.Time) *Limiter {
	return &Limiter{max: max, window: window, now: now, counts: map[string]attempts{}}
}

// Allow counts one attempt for key and reports whether it is within the limit.
func (l *Limiter) Allow(key string) bool {
	return l.AllowUpTo(key, l.max)
}

// AllowUpTo is Allow with a limit of its own for this key.
func (l *Limiter) AllowUpTo(key string, limit int) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	// Forget old keys, so the map cannot grow for ever.
	maps.DeleteFunc(l.counts, func(_ string, a attempts) bool { return now.Sub(a.start) >= l.window })
	a, ok := l.counts[key]
	if !ok {
		a.start = now
	}
	a.n++
	l.counts[key] = a
	return a.n <= limit
}
