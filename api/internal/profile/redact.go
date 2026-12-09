package profile

import (
	"fmt"
	"io"
	"log/slog"
)

// redacted is the only text a Profile or an Input ever prints. Health data must
// not reach logs, error messages or test output by accident (see CLAUDE.md, "Privacy").
const redacted = "profile{redacted}"

// redactedInput is the text for Input, so a log line shows which type was hidden.
const redactedInput = "input{redacted}"

// Format implements fmt.Formatter. fmt calls it for every verb (%v, %+v, %#v,
// %s, and also %d, %f, %e, which would bypass String and print the numbers).
// It ignores the verb, the width and the flags, and writes the redacted text.
// It returns nothing.
//
// Limits (no method can fix them):
//   - fmt cannot call methods on a value held in an UNEXPORTED field of another
//     struct, so fmt.Sprintf("%+v", struct{ p Profile }{p}) prints the values.
//   - %p, %T and the %w of fmt.Errorf do not call Format: %p and %w on a Profile
//     print the values. Never pass a Profile or an Input to them.
//   - slog resolves LogValue only on the top-level value, and JSONHandler marshals
//     exported fields, so logging a slice, map or struct that holds an Input
//     prints its values. json.Marshal(Input) leaks for the same reason.
//
// Never format or log a struct that holds a Profile or an Input.
func (p Profile) Format(f fmt.State, _ rune) { writeRedacted(f) }

// String implements fmt.Stringer for code that calls it directly.
func (p Profile) String() string { return redacted }

// LogValue implements slog.LogValuer: a Profile passed to slog is logged as
// the redacted text. log/slog is standard library, so this does not cross a layer boundary.
func (p Profile) LogValue() slog.Value { return slog.StringValue(redacted) }

// Format implements fmt.Formatter for Input; see Profile.Format.
func (in Input) Format(f fmt.State, _ rune) { _, _ = io.WriteString(f, redactedInput) }

// String implements fmt.Stringer for Input.
func (in Input) String() string { return redactedInput }

// LogValue implements slog.LogValuer for Input.
func (in Input) LogValue() slog.Value { return slog.StringValue(redactedInput) }

// writeRedacted writes the redacted text to w. The write error is ignored on
// purpose: fmt.State has no way to report it and there is nothing to retry.
func writeRedacted(w io.Writer) { _, _ = io.WriteString(w, redacted) }
