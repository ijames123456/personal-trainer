// Package httpapi is the HTTP layer: routes, JSON shapes, status codes and
// middleware. It holds no business rules; those stay in package workout.
package httpapi

import (
	"log/slog"
	"net/http"

	"personaltrainer/api/internal/workout"
)

// NewHandler builds the routes for the exercise API and wraps them in middleware.
// svc runs the use cases; log receives the request logs.
// Order, outside to inside: requestID, logRequests, recoverPanic, routes.
// Recovery is innermost so a panic becomes a 500 that logRequests can still see.
func NewHandler(svc *workout.Service, log *slog.Logger) http.Handler {
	h := &handlers{svc: svc, log: log}
	mux := http.NewServeMux()
	// Go 1.22+ patterns carry the method and path variables: no router library needed.
	mux.HandleFunc("POST /exercises", h.createExercise)
	mux.HandleFunc("GET /exercises", h.listExercises)
	mux.HandleFunc("GET /exercises/{id}", h.getExercise)
	return requestID(logRequests(log, recoverPanic(log, mux)))
}
