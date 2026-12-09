package workout_test

import (
	"testing"

	"personaltrainer/api/internal/workout"
	"personaltrainer/api/internal/workout/repotest"
)

// TestMemoryRepositoryContract runs the shared repository contract against
// MemoryRepository. It is an external test package (workout_test) because
// repotest imports workout; an internal test would be an import cycle.
func TestMemoryRepositoryContract(t *testing.T) {
	repotest.Run(t, func(*testing.T) workout.Repository {
		return workout.NewMemoryRepository()
	})
}
