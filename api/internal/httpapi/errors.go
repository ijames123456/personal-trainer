package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/profile"
	"personaltrainer/api/internal/workout"
)

// statusClientClosed is nginx's non-standard "client closed request" status,
// used only so the access log can tell a hang-up from a success.
const statusClientClosed = 499

// errorBody is the JSON envelope of every error: {"error":{...}}.
type errorBody struct {
	Error errorDetail `json:"error"`
}

// errorDetail is the inside of the envelope. Field and Fields are set for
// errors about a field only. Field and Message repeat the first entry of
// Fields, so a client that knows one field keeps working.
type errorDetail struct {
	Code    string       `json:"code"`
	Field   string       `json:"field,omitempty"`
	Message string       `json:"message"`
	Fields  []fieldError `json:"fields,omitempty"`
}

// fieldError is one broken field.
type fieldError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

// writeError sends the error envelope with the given status.
// d.Code is a stable machine-readable name; d.Message is fixed text for people.
func writeError(w http.ResponseWriter, status int, d errorDetail) {
	writeJSON(w, status, errorBody{Error: d})
}

// fieldErrors lists every validation error inside err, in order. The domains
// have their own types, and errors.As would give only the first one of an
// errors.Join, so this walks the tree itself. err may be nil.
func fieldErrors(err error) []fieldError {
	switch e := err.(type) {
	case *workout.ValidationError:
		return []fieldError{{Field: e.Field, Message: e.Message}}
	case *auth.ValidationError:
		return []fieldError{{Field: e.Field, Message: e.Message}}
	case *profile.ValidationError:
		return []fieldError{{Field: e.Field, Message: e.Message}}
	case interface{ Unwrap() error }:
		return fieldErrors(e.Unwrap())
	case interface{ Unwrap() []error }:
		return joinedFieldErrors(e.Unwrap())
	default:
		return nil
	}
}

// joinedFieldErrors returns the field errors of every error in errs.
func joinedFieldErrors(errs []error) []fieldError {
	var all []fieldError
	for _, err := range errs {
		all = append(all, fieldErrors(err)...)
	}
	return all
}

// writeFieldError sends an error about one field.
func writeFieldError(w http.ResponseWriter, status int, code, field, message string) {
	writeError(w, status, errorDetail{
		Code: code, Field: field, Message: message,
		Fields: []fieldError{{Field: field, Message: message}},
	})
}

// respondError is the one place that turns an error into an HTTP answer.
// Known errors get their own status and a fixed message. Anything else is a 500
// with a generic message; the real error goes to the log with the request ID and
// never to the client. log is the server logger; err must not be nil.
// The log gets err verbatim, so a repository must never put a DSN, a query or
// health data into an error it returns (CLAUDE.md: never log them).
func respondError(w http.ResponseWriter, r *http.Request, log *slog.Logger, err error) {
	fields := fieldErrors(err)
	var tooBig *http.MaxBytesError
	switch {
	case errors.Is(err, context.Canceled) && r.Context().Err() != nil:
		// The request context is done, so the client hung up (a cancel from some
		// inner context would leave r.Context() alive and stay a 500).
		// Not a server fault, so no error log. 499 is the
		// de-facto "client closed request" code; nobody is left to read it.
		log.Debug("request canceled by client", "request_id", requestIDFrom(r.Context()))
		writeError(w, statusClientClosed, errorDetail{Code: "canceled", Message: "request canceled"})
	case len(fields) > 0:
		writeError(w, http.StatusBadRequest, errorDetail{
			Code: "validation", Field: fields[0].Field, Message: fields[0].Message, Fields: fields,
		})
	case errors.Is(err, auth.ErrUsernameTaken):
		writeFieldError(w, http.StatusConflict, "conflict", "username", "username is already taken")
	case errors.Is(err, auth.ErrBadCredentials):
		writeError(w, http.StatusUnauthorized, errorDetail{Code: "bad_credentials", Message: "wrong username or password"})
	case errors.Is(err, auth.ErrUnauthorized):
		writeError(w, http.StatusUnauthorized, errorDetail{Code: "unauthorized", Message: "sign in first"})
	case errors.Is(err, profile.ErrNotFound):
		writeError(w, http.StatusNotFound, errorDetail{Code: "not_found", Message: "profile not found"})
	case errors.Is(err, workout.ErrNotFound):
		writeError(w, http.StatusNotFound, errorDetail{Code: "not_found", Message: "exercise not found"})
	case errors.Is(err, workout.ErrConflict):
		writeFieldError(w, http.StatusConflict, "conflict", "id", "ID is already used")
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
