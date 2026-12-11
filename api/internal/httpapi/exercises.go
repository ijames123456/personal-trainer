package httpapi

import (
	"context"
	"log/slog"
	"net/http"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/workout"
)

// exerciseRequest is the JSON a client sends to create an exercise.
// It is a separate type from workout.Exercise so the wire format can change
// without touching the domain. ID is optional: a client sends one so that a
// retry does not create the exercise twice.
type exerciseRequest struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Group string `json:"group"`
}

// exerciseResponse is the JSON the API returns for one exercise.
type exerciseResponse struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Group string `json:"group"`
}

// listResponse wraps a list in an object, not a bare array, so a field such as
// a page cursor can be added later without breaking clients.
type listResponse struct {
	Items []exerciseResponse `json:"items"`
}

// handlers holds what the HTTP handlers need: the use cases and a logger.
// Handlers are methods on it, which is how Go passes dependencies (no DI container).
// Deps is embedded, so h.Exercises is short for h.Deps.Exercises.
type handlers struct {
	Deps
	log *slog.Logger
}

// toResponse converts a domain exercise to its JSON shape.
func toResponse(e workout.Exercise) exerciseResponse {
	return exerciseResponse{ID: e.ID, Name: e.Name, Group: string(e.Group)}
}

// createExercise handles POST /exercises. It answers 201 with a Location header,
// or 200 when the same request was already done. Signing in is required.
// w is the response; r is the request, whose context goes down to the repository.
func (h *handlers) createExercise(w http.ResponseWriter, r *http.Request, _ auth.User) {
	var req exerciseRequest
	if err := decodeJSON(w, r, &req); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	e, created, err := h.addExercise(r.Context(), req)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	w.Header().Set("Location", "/exercises/"+e.ID)
	status := http.StatusCreated
	if !created {
		status = http.StatusOK
	}
	writeJSON(w, status, toResponse(e))
}

// addExercise picks the use case: the server makes the ID when req has none.
// ctx is the request context. created is false for a repeated request.
func (h *handlers) addExercise(ctx context.Context, req exerciseRequest) (workout.Exercise, bool, error) {
	group := workout.MuscleGroup(req.Group)
	if req.ID != "" {
		return h.Exercises.AddWithID(ctx, req.ID, req.Name, group)
	}
	e, err := h.Exercises.Add(ctx, req.Name, group)
	return e, true, err
}

// getExercise handles GET /exercises/{id}. w is the response; r is the request.
func (h *handlers) getExercise(w http.ResponseWriter, r *http.Request) {
	e, err := h.Exercises.Get(r.Context(), r.PathValue("id"))
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, toResponse(e))
}

// listExercises handles GET /exercises?group=legs.
// A missing or unknown group is a validation error from the service (400).
// An empty result is "items":[] and never null. w is the response; r is the request.
func (h *handlers) listExercises(w http.ResponseWriter, r *http.Request) {
	list, err := h.Exercises.ListByGroup(r.Context(), workout.MuscleGroup(r.URL.Query().Get("group")))
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	items := make([]exerciseResponse, 0, len(list))
	for _, e := range list {
		items = append(items, toResponse(e))
	}
	writeJSON(w, http.StatusOK, listResponse{Items: items})
}
