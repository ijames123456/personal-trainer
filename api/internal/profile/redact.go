package profile

import "log/slog"

// redacted is the only text a Profile ever prints. Health data must not reach
// logs, error messages or test output by accident (see CLAUDE.md, "Privacy").
const redacted = "profile{redacted}"

// String implements fmt.Stringer, so %v, %+v and %s print no values.
// Without it, fmt would print the unexported fields.
func (p Profile) String() string { return redacted }

// GoString implements fmt.GoStringer, which %#v uses instead of String.
func (p Profile) GoString() string { return redacted }

// LogValue implements slog.LogValuer: a Profile passed to slog is logged as
// "[redacted]". log/slog is standard library, so this does not cross a layer boundary.
func (p Profile) LogValue() slog.Value { return slog.StringValue("[redacted]") }
