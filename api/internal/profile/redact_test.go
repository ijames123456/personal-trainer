package profile

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"testing"
)

// secrets are the values of valid() in their text forms, as they would appear
// if redaction failed. They are synthetic.
var secrets = []string{"72.5", "175", "1990", "male", "moderate", "maintain"}

// dropTime removes the time attribute from slog output: its nanoseconds are
// random digits that could contain a secret such as "175" by chance.
func dropTime(_ []string, a slog.Attr) slog.Attr {
	if a.Key == slog.TimeKey {
		return slog.Attr{}
	}
	return a
}

// assertNoSecrets fails the test when out contains any value of valid().
// t is the test handle; out is the text to check; it returns nothing.
func assertNoSecrets(t *testing.T, out string) {
	t.Helper()
	for _, secret := range secrets {
		if strings.Contains(out, secret) {
			t.Errorf("output %q leaks %q", out, secret)
		}
	}
}

// TestProfileIsRedacted checks that no formatting verb (numeric ones included),
// no slog handler and no json.Marshal prints a value from the profile.
func TestProfileIsRedacted(t *testing.T) {
	p, _ := New(valid(), now)
	var logBuf bytes.Buffer
	slog.New(slog.NewJSONHandler(&logBuf, &slog.HandlerOptions{ReplaceAttr: dropTime})).Info("saved", "profile", p)
	// SA9005 is the point of this check: unexported fields marshal to {}, so nothing leaks.
	jsonOut, err := json.Marshal(p) //nolint:staticcheck // deliberate: proves Profile has no JSON form
	if err != nil {
		t.Fatal(err)
	}

	outputs := []string{
		fmt.Sprintf("%v", p), fmt.Sprintf("%+v", p), fmt.Sprintf("%#v", p),
		fmt.Sprintf("%d", p), fmt.Sprintf("%f", p), fmt.Sprintf("%e", p),
		fmt.Sprintf("%v", &p), logBuf.String(), string(jsonOut),
	}
	for _, out := range outputs {
		assertNoSecrets(t, out)
	}
	if !strings.Contains(logBuf.String(), redacted) {
		t.Errorf("slog should print %q, got %s", redacted, logBuf.String())
	}
}

// TestInputIsRedacted checks the same for Input, the type a caller is most
// likely to log by mistake before New has run.
func TestInputIsRedacted(t *testing.T) {
	in := valid()
	var logBuf bytes.Buffer
	slog.New(slog.NewTextHandler(&logBuf, &slog.HandlerOptions{ReplaceAttr: dropTime})).Info("got", "input", in)
	for _, out := range []string{fmt.Sprintf("%v", in), fmt.Sprintf("%+v", in), fmt.Sprintf("%#v", in), fmt.Sprintf("%f", in), logBuf.String()} {
		assertNoSecrets(t, out)
	}
	if out := fmt.Sprintf("%v", in); !strings.Contains(out, redactedInput) {
		t.Errorf("fmt should print %q, got %q", redactedInput, out)
	}
	if !strings.Contains(logBuf.String(), redactedInput) {
		t.Errorf("slog should print %q, got %s", redactedInput, logBuf.String())
	}
}

// holder keeps a Profile in an UNEXPORTED field, as a careless caller might.
type holder struct{ p Profile }

// TestRedactionLimitUnexportedField documents a known limit instead of hiding
// it: fmt cannot call methods on an unexported field, so the values leak.
// If this test ever fails, the limit is gone and CONTEXT.md can be relaxed.
func TestRedactionLimitUnexportedField(t *testing.T) {
	p, _ := New(valid(), now)
	if out := fmt.Sprintf("%+v", holder{p}); !strings.Contains(out, "72.5") {
		t.Fatalf("expected the known leak, got %q", out)
	}
}

// TestRedactionLimitsOfFmtAndSlog documents the limits no method can fix: %p on
// a value and json.Marshal(Input) and a nested Input in a JSON log still print the values. (%w is not tested: go vet rejects a constant format.)
func TestRedactionLimitsOfFmtAndSlog(t *testing.T) {
	p, _ := New(valid(), now)
	if out := fmt.Sprintf("%p", p); !strings.Contains(out, "72.5") {
		t.Errorf("expected the known %%p leak, got %q", out)
	}
	if out, err := json.Marshal(valid()); err != nil || !strings.Contains(string(out), "72.5") {
		t.Errorf("expected the known json.Marshal(Input) leak, got %s (%v)", out, err)
	}
	var logBuf bytes.Buffer
	slog.New(slog.NewJSONHandler(&logBuf, &slog.HandlerOptions{ReplaceAttr: dropTime})).Info("got", "inputs", []Input{valid()})
	if !strings.Contains(logBuf.String(), "72.5") {
		t.Errorf("expected the known nested-Input leak, got %s", logBuf.String())
	}
}
