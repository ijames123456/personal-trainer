package workout

import (
	"context"
	"encoding/json"
	"slices"
	"sync"
)

// owned is a map key: the owner and the record ID.
type owned struct {
	userID, id string
}

// MemoryTrainingRepository keeps workouts and programs in maps, as JSON bytes.
// Bytes cannot be changed through a slice the caller still holds, and they
// behave like the database column.
type MemoryTrainingRepository struct {
	mu       sync.RWMutex
	workouts map[owned][]byte
	programs map[owned][]byte
}

// Compile-time check that the type satisfies TrainingRepository.
var _ TrainingRepository = (*MemoryTrainingRepository)(nil)

// NewMemoryTrainingRepository returns an empty repository.
func NewMemoryTrainingRepository() *MemoryTrainingRepository {
	return &MemoryTrainingRepository{workouts: map[owned][]byte{}, programs: map[owned][]byte{}}
}

// idsOf returns the sorted IDs that userID owns in m. The result is never nil.
func idsOf(m map[owned][]byte, userID string) []string {
	ids := []string{}
	for k := range m {
		if k.userID == userID {
			ids = append(ids, k.id)
		}
	}
	slices.Sort(ids)
	return ids
}

// decodeAll returns the records of userID among ids, in the order of ids.
// A missing ID is left out. The result is never nil; the error is a decode error.
func decodeAll[T any](m map[owned][]byte, userID string, ids []string) ([]T, error) {
	out := []T{}
	for _, id := range ids {
		data, ok := m[owned{userID, id}]
		if !ok {
			continue
		}
		var v T
		if err := json.Unmarshal(data, &v); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, nil
}

// WorkoutIDs implements TrainingRepository.
func (r *MemoryTrainingRepository) WorkoutIDs(ctx context.Context, userID string) ([]string, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	return idsOf(r.workouts, userID), nil
}

// Workouts implements TrainingRepository.
func (r *MemoryTrainingRepository) Workouts(ctx context.Context, userID string, ids []string) ([]Workout, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	unique := slices.Clone(ids)
	slices.Sort(unique)
	r.mu.RLock()
	defer r.mu.RUnlock()
	return decodeAll[Workout](r.workouts, userID, slices.Compact(unique))
}

// CreateWorkout implements TrainingRepository.
func (r *MemoryTrainingRepository) CreateWorkout(ctx context.Context, userID string, w Workout) (Workout, bool, error) {
	if err := ctx.Err(); err != nil {
		return Workout{}, false, err
	}
	data, err := json.Marshal(w)
	if err != nil {
		return Workout{}, false, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	key := owned{userID, w.ID}
	old, ok := r.workouts[key]
	if !ok {
		r.workouts[key] = data
		return w, true, nil
	}
	var stored Workout
	err = json.Unmarshal(old, &stored)
	return stored, false, err
}

// Programs implements TrainingRepository.
func (r *MemoryTrainingRepository) Programs(ctx context.Context, userID string) ([]Program, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	return decodeAll[Program](r.programs, userID, idsOf(r.programs, userID))
}

// PutProgramIfNewer implements TrainingRepository.
func (r *MemoryTrainingRepository) PutProgramIfNewer(ctx context.Context, userID string, p Program) (Program, error) {
	if err := ctx.Err(); err != nil {
		return Program{}, err
	}
	data, err := json.Marshal(p)
	if err != nil {
		return Program{}, err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	key := owned{userID, p.ID}
	old, ok := r.programs[key]
	if !ok {
		r.programs[key] = data
		return p, nil
	}
	var stored Program
	if err := json.Unmarshal(old, &stored); err != nil {
		return Program{}, err
	}
	if stored.UpdatedAt >= p.UpdatedAt {
		return stored, nil
	}
	r.programs[key] = data
	return p, nil
}

// DeleteTraining implements TrainingRepository.
func (r *MemoryTrainingRepository) DeleteTraining(ctx context.Context, userID string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, id := range idsOf(r.workouts, userID) {
		delete(r.workouts, owned{userID, id})
	}
	for _, id := range idsOf(r.programs, userID) {
		delete(r.programs, owned{userID, id})
	}
	return nil
}
