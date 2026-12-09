package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"net/http"
	"runtime/debug"
	"time"
)

// ctxKey is a private type, so no other package can collide with our context key.
type ctxKey struct{}

// requestIDFrom returns the request ID stored by requestID, or "" when there is none.
// ctx is the request context.
func requestIDFrom(ctx context.Context) string {
	id, _ := ctx.Value(ctxKey{}).(string)
	return id
}

// requestID gives each request a fresh random ID. It stores it in the context
// for the logs and sends it back in X-Request-ID. An incoming X-Request-ID is
// ignored: a client could use it to forge or flood our logs.
// next is the handler to wrap; it returns the wrapped handler.
func requestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var b [16]byte
		_, _ = rand.Read(b[:]) // never fails since Go 1.24
		id := hex.EncodeToString(b[:])
		w.Header().Set("X-Request-ID", id)
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, id)))
	})
}

// statusRecorder remembers the status code a handler wrote, so logRequests can log it.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

// WriteHeader records code and passes it on.
func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

// Unwrap lets http.ResponseController reach the real writer (Flush and so on),
// which a plain wrapper would otherwise hide.
func (s *statusRecorder) Unwrap() http.ResponseWriter { return s.ResponseWriter }

// logRequests logs one line per request: method, route pattern, status, duration, ID.
// It logs r.Pattern ("GET /exercises/{id}"), not the URL, so IDs and query
// strings never reach the log. It never logs headers or bodies.
// log is the logger; next is the handler to wrap.
func logRequests(log *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		log.Info("request",
			"method", r.Method,
			"pattern", r.Pattern,
			"status", rec.status,
			"duration_ms", time.Since(start).Milliseconds(),
			"request_id", requestIDFrom(r.Context()),
		)
	})
}

// recoverPanic turns a panic in a handler into a 500 so one bad request cannot
// stop the server. It sits inside logRequests, so the log sees the 500.
// http.ErrAbortHandler is re-panicked: it is the standard way to abort a response.
// Limit: if the handler already sent its header, the 500 is only logged; the
// client keeps the status it got and Go warns about a superfluous WriteHeader.
// log is the logger; next is the handler to wrap.
func recoverPanic(log *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			v := recover()
			if v == nil {
				return
			}
			if v == http.ErrAbortHandler {
				panic(v)
			}
			log.Error("panic in handler", "request_id", requestIDFrom(r.Context()), "panic", fmt.Sprint(v), "stack", string(debug.Stack()))
			writeError(w, http.StatusInternalServerError, errorDetail{Code: "internal", Message: "internal error"})
		}()
		next.ServeHTTP(w, r)
	})
}
