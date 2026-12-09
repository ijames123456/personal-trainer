package profile

import (
	"slices"
	"strings"
	"testing"
)

// TestActivityLevelRoundTrip checks that Parse(String(a)) gives a back for all
// five levels.
func TestActivityLevelRoundTrip(t *testing.T) {
	for a := Sedentary; a <= VeryActive; a++ {
		got, err := ParseActivityLevel(a.String())
		if err != nil || got != a {
			t.Errorf("level %d: got %v, %v", a, got, err)
		}
	}
}

// TestActivityLevelStringOutOfRange checks the text for values that are not real levels.
func TestActivityLevelStringOutOfRange(t *testing.T) {
	if got := ActivityLevel(0).String(); got != "ActivityLevel(0)" {
		t.Errorf("zero value: got %q", got)
	}
	if got := ActivityLevel(42).String(); got != "ActivityLevel(42)" {
		t.Errorf("42: got %q", got)
	}
}

// TestParseActivityLevelUnknown checks that bad names give a ValidationError
// that does not repeat the input.
func TestParseActivityLevelUnknown(t *testing.T) {
	for _, s := range []string{"", "Light", "secret-input"} {
		_, err := ParseActivityLevel(s)
		if !slices.Equal(Fields(err), []string{"activity_level"}) {
			t.Errorf("%q: want activity_level, got %v", s, err)
		}
		if s != "" && strings.Contains(err.Error(), s) {
			t.Errorf("error repeats the input %q", s)
		}
	}
}
