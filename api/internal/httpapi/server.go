// Package httpapi is the HTTP layer: routes, JSON shapes, status codes and
// middleware. It holds no business rules; those stay in package workout.
package httpapi

import (
	"log/slog"
	"net/http"
	"net/netip"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/profile"
	"personaltrainer/api/internal/workout"
)

// Deps is what the handlers need. Go has no DI container: main builds each
// part and passes it in.
type Deps struct {
	Exercises *workout.Service
	Accounts  *auth.Service
	Profiles  *profile.Service
	Training  *workout.TrainingService
	// Attempts limits sign-up, sign-in and password checks.
	Attempts *auth.Limiter
	// AllowSignup opens POST /auth/signup. Off unless the operator turns it on.
	AllowSignup bool
	// SecureCookie marks the session cookie Secure (HTTPS only). Turn it off
	// only for development on http://localhost.
	SecureCookie bool
	// TrustedProxies are the networks of our own reverse proxies. Only their
	// X-Forwarded-For is believed. Empty means the server is reached directly.
	TrustedProxies []netip.Prefix
}

// NewHandler builds the routes of the API and wraps them in middleware.
// deps runs the use cases; log receives the request logs.
// Order, outside to inside: requestID, logRequests, recoverPanic, CSRF, routes.
// Recovery is outside the routes so a panic becomes a 500 that logRequests can see.
func NewHandler(deps Deps, log *slog.Logger) http.Handler {
	h := &handlers{Deps: deps, log: log}
	mux := http.NewServeMux()
	// Go 1.22+ patterns carry the method and path variables: no router library needed.
	mux.HandleFunc("POST /exercises", h.requireUser(h.createExercise))
	mux.HandleFunc("GET /exercises", h.listExercises)
	mux.HandleFunc("GET /exercises/{id}", h.getExercise)
	mux.HandleFunc("POST /auth/signup", h.signUp)
	mux.HandleFunc("POST /auth/login", h.login)
	mux.HandleFunc("POST /auth/logout", h.logout)
	mux.HandleFunc("POST /auth/logout-all", h.requireUser(h.logoutAll))
	mux.HandleFunc("GET /me", h.requireUser(h.getMe))
	mux.HandleFunc("POST /me/delete", h.requireUser(h.deleteAccount))
	mux.HandleFunc("GET /me/profile", h.requireUser(h.getProfile))
	mux.HandleFunc("PUT /me/profile", h.requireUser(h.putProfile))
	mux.HandleFunc("GET /me/workouts/ids", h.requireUser(h.listWorkoutIDs))
	mux.HandleFunc("GET /me/workouts", h.requireUser(h.getWorkouts))
	mux.HandleFunc("POST /me/workouts", h.requireUser(h.postWorkouts))
	mux.HandleFunc("GET /me/programs", h.requireUser(h.listPrograms))
	mux.HandleFunc("PUT /me/programs/{id}", h.requireUser(h.putProgram))
	return requestID(logRequests(log, recoverPanic(log, sameOriginOnly(mux))))
}

// sameOriginOnly refuses a state-changing request that another site made a
// browser send (CSRF). It reads Sec-Fetch-Site, or compares Origin with Host.
// A request without those headers, such as from curl, passes: no browser was
// tricked into sending a victim's cookie. next is the handler to wrap.
func sameOriginOnly(next http.Handler) http.Handler {
	protection := http.NewCrossOriginProtection()
	protection.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusForbidden, errorDetail{Code: "forbidden", Message: "cross-origin request refused"})
	}))
	return protection.Handler(next)
}
