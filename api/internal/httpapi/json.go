package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
)

// maxBodyBytes caps a request body. An exercise is a name and a group, so
// 16 KiB is far more than a real request needs and still cheap to read.
const maxBodyBytes = 16 << 10

// Errors for a request the client got wrong. respondError maps them to a status.
var (
	errInvalidJSON      = errors.New("invalid JSON body")
	errUnsupportedMedia = errors.New("content type must be application/json")
)

// decodeJSON is decodeJSONLimit with the normal body limit, maxBodyBytes.
// w, r and dst are passed on; it returns the same errors.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	return decodeJSONLimit(w, r, dst, maxBodyBytes)
}

// decodeJSONLimit reads one JSON value from the request body into dst.
// It limits the body to limit bytes, refuses unknown fields and refuses data after the
// first value. It returns errUnsupportedMedia for a wrong Content-Type, the
// *http.MaxBytesError for a body over the limit, and errInvalidJSON for
// anything else. The decoder's own error text is dropped on purpose: it can
// quote the client's input.
func decodeJSONLimit(w http.ResponseWriter, r *http.Request, dst any, limit int64) error {
	mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mt != "application/json" {
		return errUnsupportedMedia
	}
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return classifyDecodeError(err)
	}
	// A second Decode must hit the end of the body; otherwise something trails the value.
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return classifyDecodeError(err)
	}
	return nil
}

// classifyDecodeError keeps a *http.MaxBytesError as it is, so the caller can
// answer 413, and turns every other decoder error into errInvalidJSON.
// err is the error the decoder returned; it must not be nil.
func classifyDecodeError(err error) error {
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		return tooBig
	}
	return errInvalidJSON
}

// writeJSON sends v as JSON with the given status. It encodes first, so an
// encoding failure can still become a clean 500 instead of a half-written body.
// w is the response; status is the HTTP status code; v is any JSON-encodable value.
func writeJSON(w http.ResponseWriter, status int, v any) {
	var buf bytes.Buffer
	if err := json.NewEncoder(&buf).Encode(v); err != nil {
		// Plain text, not the envelope: our own response types are plain structs
		// and cannot fail to encode, so this is a last-resort guard only.
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	// The client may have gone away; there is nobody to tell about a failed write.
	_, _ = w.Write(buf.Bytes())
}
