package workout

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
)

// ctx0 is the context for tests that do not exercise cancellation.
var ctx0 = context.Background()

// TestAddValidation checks each rule with a table of inputs.
// It takes the test handle; a failing row fails only its own subtest.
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
		{"thai base letters count as one rune", strings.Repeat("ก", 100), Core, ""},
		{"thai marks count as runes: 99 fits", strings.Repeat("กี่", 33), Core, ""},
		{"thai marks count as runes: 102 does not", strings.Repeat("กี่", 34), Core, "name"},
		{"invalid utf-8", "Squat\xff", Legs, "name"},
		{"newline", "Squat\nPress", Legs, "name"},
		{"nul byte", "Squat\x00", Legs, "name"},
		{"unknown group", "Squat", MuscleGroup("neck"), "group"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := NewService(NewMemoryRepository()).Add(ctx0, tt.input, tt.group)
			assertField(t, err, tt.wantField)
		})
	}
}

// TestValidateTrimsTheName checks that Validate gives the same answer as Add
// when the name has surrounding spaces: 100 letters plus spaces is valid.
func TestValidateTrimsTheName(t *testing.T) {
	e := Exercise{Name: "  " + strings.Repeat("a", 100) + "  ", Group: Legs}
	if err := e.Validate(); err != nil {
		t.Fatalf("want no error, got %v", err)
	}
}

// assertField fails the test unless err is nil (wantField == "") or a
// *ValidationError for wantField. t is the test handle; it returns nothing.
func assertField(t *testing.T, err error, wantField string) {
	t.Helper()
	if wantField == "" && err == nil {
		return
	}
	if wantField == "" {
		t.Fatalf("want no error, got %v", err)
	}
	var ve *ValidationError
	if !errors.As(err, &ve) || ve.Field != wantField {
		t.Fatalf("want ValidationError on %q, got %v", wantField, err)
	}
}

// TestAddAssignsIDAndTrimsName checks the server-side rules of Add.
func TestAddAssignsIDAndTrimsName(t *testing.T) {
	svc := NewService(NewMemoryRepository())
	e, err := svc.Add(ctx0, "  Bench press  ", Chest)
	if err != nil {
		t.Fatal(err)
	}
	if e.Name != "Bench press" || !validID(e.ID) {
		t.Fatalf("unexpected exercise %+v", e)
	}
}

// TestAddThenGet checks the round trip through the repository.
func TestAddThenGet(t *testing.T) {
	svc := NewService(NewMemoryRepository())
	added, err := svc.Add(ctx0, "Deadlift", Back)
	if err != nil {
		t.Fatal(err)
	}
	got, err := svc.Get(ctx0, added.ID)
	if err != nil || got != added {
		t.Fatalf("want %+v, got %+v (err %v)", added, got, err)
	}
}

// TestGetNotFound checks that errors.Is sees ErrNotFound through the wrapping.
func TestGetNotFound(t *testing.T) {
	_, err := NewService(NewMemoryRepository()).Get(ctx0, idPrefix+strings.Repeat("0", idHexLength))
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

// TestGetMalformedID checks that a bad ID is a validation error and never
// appears in the error text.
func TestGetMalformedID(t *testing.T) {
	for _, id := range []string{"", "e_missing", "x_" + strings.Repeat("0", 32), "e_" + strings.Repeat("A", 32), "e_" + strings.Repeat("z", 32)} {
		_, err := NewService(NewMemoryRepository()).Get(ctx0, id)
		assertField(t, err, "id")
		if id != "" && strings.Contains(err.Error(), id) {
			t.Fatalf("error text echoes the id %q", id)
		}
	}
}

// failingRepo is a fake Repository whose Save always fails.
type failingRepo struct{ *MemoryRepository }

var errBoom = errors.New("disk on fire")

// Save returns errBoom without storing anything.
func (failingRepo) Save(context.Context, Exercise) error { return errBoom }

// TestAddWrapsRepositoryError checks that a storage failure is wrapped, not
// swallowed, and is not a validation error.
func TestAddWrapsRepositoryError(t *testing.T) {
	svc := NewService(failingRepo{NewMemoryRepository()})
	_, err := svc.Add(ctx0, "Squat", Legs)
	var ve *ValidationError
	if !errors.Is(err, errBoom) || errors.As(err, &ve) {
		t.Fatalf("want wrapped errBoom, got %v", err)
	}
}

// TestSaveIsAnUpsert checks that saving the same ID twice keeps one record.
func TestSaveIsAnUpsert(t *testing.T) {
	repo := NewMemoryRepository()
	id := idPrefix + strings.Repeat("a", idHexLength)
	for _, name := range []string{"Squat", "Front squat"} {
		if err := repo.Save(ctx0, Exercise{ID: id, Name: name, Group: Legs}); err != nil {
			t.Fatal(err)
		}
	}
	list, err := repo.ListByGroup(ctx0, Legs)
	if err != nil || len(list) != 1 || list[0].Name != "Front squat" {
		t.Fatalf("want one updated record, got %+v", list)
	}
}

// TestListByGroup is the lesson's exercise: only the asked group comes back,
// ordered by ID, and an unknown group is a validation error.
func TestListByGroup(t *testing.T) {
	svc := NewService(NewMemoryRepository())
	// 20 random IDs make a missing sort show up in practically every run.
	for range 20 {
		if _, err := svc.Add(ctx0, "Squat", Legs); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := svc.Add(ctx0, "Bench press", Chest); err != nil {
		t.Fatal(err)
	}
	legs, err := svc.ListByGroup(ctx0, Legs)
	if err != nil || len(legs) != 20 {
		t.Fatalf("want 20 legs exercises, got %d (err %v)", len(legs), err)
	}
	for i, e := range legs {
		if e.Group != Legs || (i > 0 && legs[i-1].ID >= e.ID) {
			t.Fatalf("want legs only, ordered by ID, got %+v", legs)
		}
	}
	back, err := svc.ListByGroup(ctx0, Back)
	if err != nil || len(back) != 0 {
		t.Fatalf("want an empty list, got %d (err %v)", len(back), err)
	}
	_, err = svc.ListByGroup(ctx0, MuscleGroup("neck"))
	assertField(t, err, "group")
}

// TestCancelledContextStopsWork checks that a context that is already done
// reaches the repository: every call fails with context.Canceled and stores nothing.
func TestCancelledContextStopsWork(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	repo := NewMemoryRepository()
	svc := NewService(repo)
	if _, err := svc.Add(ctx, "Squat", Legs); !errors.Is(err, context.Canceled) {
		t.Fatalf("Add: want context.Canceled, got %v", err)
	}
	if _, err := svc.Get(ctx, idPrefix+strings.Repeat("0", idHexLength)); !errors.Is(err, context.Canceled) {
		t.Fatalf("Get: want context.Canceled, got %v", err)
	}
	if _, err := svc.ListByGroup(ctx, Legs); !errors.Is(err, context.Canceled) {
		t.Fatalf("ListByGroup: want context.Canceled, got %v", err)
	}
	list, err := repo.ListByGroup(ctx0, Legs)
	if err != nil || len(list) != 0 {
		t.Fatalf("want nothing stored, got %d (err %v)", len(list), err)
	}
}

// TestConcurrentUse adds and lists from many goroutines at once. It passes
// without -race too, but only `go test -race` proves the mutex works.
func TestConcurrentUse(t *testing.T) {
	svc := NewService(NewMemoryRepository())
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() { addAndList(t, svc) })
	}
	wg.Wait()
	all, err := svc.ListByGroup(ctx0, Core)
	if err != nil || len(all) != 8*20 {
		t.Fatalf("want 160 exercises, got %d (err %v)", len(all), err)
	}
}

// addAndList adds 20 core exercises and lists them after each one.
// It reports problems with t.Error because it runs outside the test goroutine.
func addAndList(t *testing.T, svc *Service) {
	for range 20 {
		if _, err := svc.Add(ctx0, "Plank", Core); err != nil {
			t.Error(err)
			return
		}
		if _, err := svc.ListByGroup(ctx0, Core); err != nil {
			t.Error(err)
			return
		}
	}
}
