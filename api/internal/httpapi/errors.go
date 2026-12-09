package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"personaltrainer/api/internal/workout"
)

// statusClientClosed is nginx's non-standard "client closed request" status,
// used only so the access log can tell a hang-up from a success.
const statusClientClosed = 499

// errorBody is the JSON envelope of every error: {"error":{...}}.
type errorBody struct {
	Error errorDetail `json:"error"`
}

// errorDetail is the inside of the envelope. Field is set for validation errors only.
type errorDetail struct {
	Code    string `json:"code"`
	Field   string `json:"field,omitempty"`
	Message string `json:"message"`
}

// writeError sends the error envelope with the given status.
// d.Code is a stable machine-readable name; d.Message is fixed text for people.
func writeError(w http.ResponseWriter, status int, d errorDetail) {
	writeJSON(w, status, errorBody{Error: d})
}

// respondError is the one place that turns an error into an HTTP answer.
// Known errors get their own status and a fixed message. Anything else is a 500
// with a generic message; the real error goes to the log with the request ID and
// never to the client. log is the server logger; err must not be nil.
// The log gets err verbatim, so a repository must never put a DSN, a query or
// health data into an error it returns (CLAUDE.md: never log them).
func respondError(w http.ResponseWriter, r *http.Request, log *slog.Logger, err error) {
	var ve *workout.ValidationError
	var tooBig *http.MaxBytesError
	switch {
	case errors.Is(err, context.Canceled) && r.Context().Err() != nil:
		// The request context is done, so the client hung up (a cancel from some
		// inner context would leave r.Context() alive and stay a 500).
		// Not a server fault, so no error log. 499 is the
		// de-facto "client closed request" code; nobody is left to read it.
		log.Debug("request canceled by client", "request_id", requestIDFrom(r.Context()))
		writeError(w, statusClientClosed, errorDetail{Code: "canceled", Message: "request canceled"})
	case errors.As(err, &ve):
		writeError(w, http.StatusBadRequest, errorDetail{Code: "validation", Field: ve.Field, Message: ve.Message})
	case errors.Is(err, workout.ErrNotFound):
		writeError(w, http.StatusNotFound, errorDetail{Code: "not_found", Message: "exercise not found"})
	case errors.Is(err, errInvalidJSON):
		writeError(w, http.StatusBadRequest, errorDetail{Code: "invalid_json", Message: "request body is not valid JSON for this endpoint"})
	case errors.As(err, &tooBig):
		writeError(w, http.StatusRequestEntityTooLarge, errorDetail{Code: "too_large", Message: "request body is too large"})
	case errors.Is(err, errUnsupportedMedia):
		writeError(w, http.StatusUnsupportedMediaType, errorDetail{Code: "unsupported_media_type", Message: "content type must be application/json"})
	default:
		log.Error("request failed", "request_id", requestIDFrom(r.Context()), "error", err)
		writeError(w, http.StatusInternalServerError, errorDetail{Code: "internal", Message: "internal error"})
	}
}
