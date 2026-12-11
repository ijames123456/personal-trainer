package workout

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"time"
)

// MaxClockSkew is how far ahead of the server a device clock may be. Without a
// limit, a device with a wrong clock would win every program conflict for ever.
const MaxClockSkew = 24 * time.Hour

// MaxBatch caps the workouts of one upload or download request.
const MaxBatch = 20

// ErrConflict means an ID is already used for different content.
var ErrConflict = errors.New("ID already used for different content")

// TrainingRepository stores workouts and programs. userID is the owner: every
// method touches that user's records only, so the same ID may exist for two
// users and neither can see or change the other's.
type TrainingRepository interface {
	// WorkoutIDs returns the IDs of every workout of the user, ordered. Never nil.
	WorkoutIDs(ctx context.Context, userID string) ([]string, error)
	// Workouts returns the user's workouts among ids, ordered by ID, each once.
	// Unknown IDs are left out. Never nil.
	Workouts(ctx context.Context, userID string, ids []string) ([]Workout, error)
	// CreateWorkout stores w unless the ID exists. It returns what is stored
	// afterwards and whether this call stored it. It never overwrites.
	CreateWorkout(ctx context.Context, userID string, w Workout) (Workout, bool, error)
	// Programs returns every program and tombstone of the user, ordered by ID. Never nil.
	Programs(ctx context.Context, userID string) ([]Program, error)
	// PutProgramIfNewer stores p unless the stored one is as new or newer (a
	// tie keeps the stored one). It returns what is stored afterwards.
	PutProgramIfNewer(ctx context.Context, userID string, p Program) (Program, error)
	// DeleteTraining removes every workout and program of the user.
	DeleteTraining(ctx context.Context, userID string) error
}

// UploadStatus says what happened to one uploaded workout.
type UploadStatus string

// The upload statuses. Only StatusCreated changed anything.
const (
	StatusCreated  UploadStatus = "created"
	StatusExists   UploadStatus = "exists"
	StatusConflict UploadStatus = "conflict"
	StatusInvalid  UploadStatus = "invalid"
)

// UploadResult is the answer for one workout of a batch. ID is empty when the
// sent one is malformed, so client text is never echoed. Err is the broken rule
// of an invalid workout, otherwise nil.
type UploadResult struct {
	ID     string
	Status UploadStatus
	Err    *ValidationError
}

// TrainingService holds the use cases of the training log.
type TrainingService struct {
	repo TrainingRepository
	now  func() time.Time
}

// NewTrainingService returns a service. repo stores the data; now is the clock.
func NewTrainingService(repo TrainingRepository, now func() time.Time) *TrainingService {
	return &TrainingService{repo: repo, now: now}
}

// WorkoutIDs returns the IDs of the user's stored workouts.
func (s *TrainingService) WorkoutIDs(ctx context.Context, userID string) ([]string, error) {
	return s.repo.WorkoutIDs(ctx, userID)
}

// Workouts returns the user's workouts with the given ids. More than MaxBatch
// IDs, or a malformed one, is a *ValidationError.
func (s *TrainingService) Workouts(ctx context.Context, userID string, ids []string) ([]Workout, error) {
	if len(ids) > MaxBatch {
		return nil, invalid("id", fmt.Sprintf("must be given at most %d times", MaxBatch))
	}
	for _, id := range ids {
		if !hasID(id, workoutPrefix) {
			return nil, invalid("id", "is not a valid workout ID")
		}
	}
	return s.repo.Workouts(ctx, userID, ids)
}

// Upload stores a batch of finished workouts and reports each one separately, in
// the order sent, so one bad record does not block the rest. A repeated upload
// answers "exists", so a client may retry after a lost answer. An error means
// the batch was too large or the storage failed; after a storage failure the
// whole batch can be sent again.
func (s *TrainingService) Upload(ctx context.Context, userID string, list []Workout) ([]UploadResult, error) {
	if len(list) > MaxBatch {
		return nil, invalid("items", fmt.Sprintf("must hold at most %d workouts", MaxBatch))
	}
	results := make([]UploadResult, 0, len(list))
	for _, w := range list {
		res, err := s.uploadOne(ctx, userID, w)
		if err != nil {
			return nil, err
		}
		results = append(results, res)
	}
	return results, nil
}

// uploadOne validates and stores the workout w of userID. An invalid workout is
// a result, not an error; the error is for a failed store.
func (s *TrainingService) uploadOne(ctx context.Context, userID string, w Workout) (UploadResult, error) {
	res := UploadResult{Status: StatusCreated}
	if hasID(w.ID, workoutPrefix) {
		res.ID = w.ID
	}
	if errors.As(w.Validate(s.now()), &res.Err) {
		res.Status = StatusInvalid
		return res, nil
	}
	stored, created, err := s.repo.CreateWorkout(ctx, userID, w)
	if err != nil {
		return UploadResult{}, fmt.Errorf("upload workout: %w", err)
	}
	if !created {
		res.Status = compareStored(stored, w)
	}
	return res, nil
}

// compareStored returns StatusExists when sent repeats stored, otherwise StatusConflict.
func compareStored(stored, sent Workout) UploadStatus {
	if reflect.DeepEqual(stored, sent) {
		return StatusExists
	}
	return StatusConflict
}

// Programs returns the user's programs, tombstones included.
func (s *TrainingService) Programs(ctx context.Context, userID string) ([]Program, error) {
	return s.repo.Programs(ctx, userID)
}

// SaveProgram stores p (or its tombstone) unless a newer copy is there, and
// returns the winner. A broken rule is a *ValidationError.
func (s *TrainingService) SaveProgram(ctx context.Context, userID string, p Program) (Program, error) {
	if err := p.Validate(s.now()); err != nil {
		return Program{}, err
	}
	if p.Deleted {
		// A tombstone keeps no content, whatever the client sent with it.
		p.Name, p.Items = "", nil
	}
	return s.repo.PutProgramIfNewer(ctx, userID, p)
}

// DeleteAll removes the user's training data.
func (s *TrainingService) DeleteAll(ctx context.Context, userID string) error {
	return s.repo.DeleteTraining(ctx, userID)
}
