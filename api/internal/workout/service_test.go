package workout

import (
	"errors"
	"strings"
	"testing"
)

// TestAddValidation checks each rule with a table of inputs.
func TestAddValidation(t *testing.T) {
	tests := []struct {
		name      string
		input     string
		group     MuscleGroup
		wantField string // empty means the input is valid
	}{
		{"valid", "Squat", Legs, ""},
		{"blank name", "   ", Legs, "name"},
		{"name at the limit", strings.Repeat("a", 100), Core, ""},
		{"name over the limit", strings.Repeat("a", 101), Core, "name"},
		{"thai counts characters not bytes", strings.Repeat("ก", 100), Core, ""},
		{"unknown group", "Squat", MuscleGroup("neck"), "group"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := NewService(NewMemoryRepository()).Add(tt.input, tt.group)
			assertField(t, err, tt.wantField)
		})
	}
}

// assertField fails the test unless err is nil (wantField == "") or a
// *ValidationError for wantField.
func assertField(t *testing.T, err error, wantField string) {
	t.Helper()
	if wantField == "" {
		if err != nil {
			t.Fatalf("want no error, got %v", err)
		}
		return
	}
	var ve *ValidationError
	if !errors.As(err, &ve) || ve.Field != wantField {
		t.Fatalf("want ValidationError on %q, got %v", wantField, err)
	}
}

// TestAddAssignsIDAndTrimsName checks the server-side rules of Add.
func TestAddAssignsIDAndTrimsName(t *testing.T) {
	svc := NewService(NewMemoryRepository())
	e, err := svc.Add("  Bench press  ", Chest)
	if err != nil {
		t.Fatal(err)
	}
	if e.Name != "Bench press" || !strings.HasPrefix(e.ID, "e_") || len(e.ID) != 34 {
		t.Fatalf("unexpected exercise %+v", e)
	}
}

// TestGetNotFound checks that errors.Is sees ErrNotFound through the wrapping.
func TestGetNotFound(t *testing.T) {
	_, err := NewService(NewMemoryRepository()).Get("e_missing")
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

// TestListByGroup is the lesson's exercise: only the asked group comes back,
// and an unknown group is a validation error.
func TestListByGroup(t *testing.T) {
	svc := NewService(NewMemoryRepository())
	for _, in := range []struct {
		name  string
		group MuscleGroup
	}{{"Squat", Legs}, {"Lunge", Legs}, {"Bench press", Chest}} {
		if _, err := svc.Add(in.name, in.group); err != nil {
			t.Fatal(err)
		}
	}
	legs, err := svc.ListByGroup(Legs)
	if err != nil || len(legs) != 2 {
		t.Fatalf("want 2 legs exercises, got %d (err %v)", len(legs), err)
	}
	back, err := svc.ListByGroup(Back)
	if err != nil || len(back) != 0 {
		t.Fatalf("want an empty list, got %d (err %v)", len(back), err)
	}
	_, err = svc.ListByGroup(MuscleGroup("neck"))
	assertField(t, err, "group")
}
