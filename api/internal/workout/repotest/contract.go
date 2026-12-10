// Package repotest holds one set of tests that every workout.Repository must
// pass. Memory and PostgreSQL run the same checks, so they cannot drift apart.
// It is like an abstract test class in xUnit that each implementation subclasses.
package repotest

import (
	"context"
	"errors"
	"testing"

	"personaltrainer/api/internal/workout"
)

// Run runs the contract against repositories made by newRepo.
// newRepo must return an EMPTY repository for each call; t is the test handle.
func Run(t *testing.T, newRepo func(t *testing.T) workout.Repository) {
	t.Helper()
	cases := map[string]func(t *testing.T, repo workout.Repository){
		"save then get":              saveThenGet,
		"save is an upsert":          saveIsUpsert,
		"create never overwrites":    createKeepsFirst,
		"get unknown is not found":   getUnknown,
		"list filters and orders":    listFiltersAndOrders,
		"empty list is not nil":      emptyListNotNil,
		"cancelled context is error": cancelledContext,
	}
	for name, fn := range cases {
		t.Run(name, func(t *testing.T) { fn(t, newRepo(t)) })
	}
}

// Valid IDs: "e_" plus 32 lower-case hex digits, so they also pass the database CHECK.
const (
	id1 = "e_00000000000000000000000000000001"
	id2 = "e_00000000000000000000000000000002"
	id3 = "e_00000000000000000000000000000003"
)

// saveThenGet checks a saved exercise comes back unchanged.
func saveThenGet(t *testing.T, repo workout.Repository) {
	want := workout.Exercise{ID: id1, Name: "Squat", Group: workout.Legs}
	if err := repo.Save(context.Background(), want); err != nil {
		t.Fatal(err)
	}
	got, err := repo.Get(context.Background(), id1)
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

// saveIsUpsert checks a second Save with the same ID replaces the first.
func saveIsUpsert(t *testing.T, repo workout.Repository) {
	ctx := context.Background()
	if err := repo.Save(ctx, workout.Exercise{ID: id1, Name: "Old", Group: workout.Legs}); err != nil {
		t.Fatal(err)
	}
	want := workout.Exercise{ID: id1, Name: "New", Group: workout.Back}
	if err := repo.Save(ctx, want); err != nil {
		t.Fatal(err)
	}
	got, err := repo.Get(ctx, id1)
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

// createKeepsFirst checks Create inserts once and then returns the stored one.
func createKeepsFirst(t *testing.T, repo workout.Repository) {
	ctx := context.Background()
	first := workout.Exercise{ID: id1, Name: "First", Group: workout.Legs}
	got, created, err := repo.Create(ctx, first)
	if err != nil || !created || got != first {
		t.Fatalf("first: %+v %v %v", got, created, err)
	}
	got, created, err = repo.Create(ctx, workout.Exercise{ID: id1, Name: "Second", Group: workout.Back})
	if err != nil || created || got != first {
		t.Fatalf("second: %+v %v %v", got, created, err)
	}
}

// getUnknown checks a missing ID gives an error that wraps ErrNotFound.
func getUnknown(t *testing.T, repo workout.Repository) {
	_, err := repo.Get(context.Background(), id1)
	if !errors.Is(err, workout.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

// listFiltersAndOrders checks the group filter and the ID order.
// The exercises are saved out of order on purpose.
func listFiltersAndOrders(t *testing.T, repo workout.Repository) {
	ctx := context.Background()
	for _, e := range []workout.Exercise{
		{ID: id3, Name: "C", Group: workout.Legs},
		{ID: id1, Name: "A", Group: workout.Legs},
		{ID: id2, Name: "B", Group: workout.Chest},
	} {
		if err := repo.Save(ctx, e); err != nil {
			t.Fatal(err)
		}
	}
	got, err := repo.ListByGroup(ctx, workout.Legs)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].ID != id1 || got[1].ID != id3 {
		t.Fatalf("want [%s %s], got %+v", id1, id3, got)
	}
}

// emptyListNotNil checks an empty result is a non-nil slice (JSON [] not null).
func emptyListNotNil(t *testing.T, repo workout.Repository) {
	got, err := repo.ListByGroup(context.Background(), workout.Core)
	if err != nil {
		t.Fatal(err)
	}
	if got == nil || len(got) != 0 {
		t.Fatalf("want empty non-nil slice, got %#v", got)
	}
}

// cancelledContext checks every method fails with context.Canceled when the
// context is already done; the HTTP layer maps that to 499.
func cancelledContext(t *testing.T, repo workout.Repository) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := repo.Save(ctx, workout.Exercise{ID: id1, Name: "X", Group: workout.Core}); !errors.Is(err, context.Canceled) {
		t.Errorf("Save: want context.Canceled, got %v", err)
	}
	if _, _, err := repo.Create(ctx, workout.Exercise{ID: id1, Name: "X", Group: workout.Core}); !errors.Is(err, context.Canceled) {
		t.Errorf("Create: want context.Canceled, got %v", err)
	}
	if _, err := repo.Get(ctx, id1); !errors.Is(err, context.Canceled) {
		t.Errorf("Get: want context.Canceled, got %v", err)
	}
	if _, err := repo.ListByGroup(ctx, workout.Core); !errors.Is(err, context.Canceled) {
		t.Errorf("ListByGroup: want context.Canceled, got %v", err)
	}
}
