package profile

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"testing"
)

// TestProfileIsRedacted checks that no formatting verb, no slog handler and no
// json.Marshal prints a value from the profile.
func TestProfileIsRedacted(t *testing.T) {
	p, _ := New(valid(), now)
	var logBuf bytes.Buffer
	slog.New(slog.NewJSONHandler(&logBuf, nil)).Info("saved", "profile", p)
	// SA9005 is the point of this check: unexported fields marshal to {}, so nothing leaks.
	jsonOut, err := json.Marshal(p) //nolint:staticcheck // deliberate: proves Profile has no JSON form
	if err != nil {
		t.Fatal(err)
	}

	outputs := []string{
		fmt.Sprintf("%v", p), fmt.Sprintf("%+v", p), fmt.Sprintf("%#v", p),
		fmt.Sprintf("%v", &p), logBuf.String(), string(jsonOut),
	}
	for _, out := range outputs {
		for _, secret := range []string{"72.5", "175", "1990", "male", "moderate", "maintain"} {
			if strings.Contains(out, secret) {
				t.Errorf("output %q leaks %q", out, secret)
			}
		}
	}
	if !strings.Contains(logBuf.String(), "[redacted]") {
		t.Errorf("slog should print [redacted], got %s", logBuf.String())
	}
}
