package httpapi

import (
	"net/http"

	"personaltrainer/api/internal/auth"
	"personaltrainer/api/internal/workout"
)

// Body limits of the training endpoints. The largest batch the web app can make
// (20 full workouts with 4-byte characters in every name) is just over 1 MiB,
// so the limit is 2 MiB; one program is far under 64 KiB.
const (
	maxWorkoutsBytes = 2 << 20
	maxProgramBytes  = 64 << 10
)

// workoutIDsResponse lists the IDs the server holds.
type workoutIDsResponse struct {
	IDs []string `json:"ids"`
}

// workoutsBody is the JSON of a batch, in an upload and in a download. The
// workouts themselves use the shape of workout.Workout.
type workoutsBody struct {
	Items []workout.Workout `json:"items"`
}

// uploadResult is the answer for one uploaded workout.
type uploadResult struct {
	ID     string       `json:"id"`
	Status string       `json:"status"`
	Fields []fieldError `json:"fields,omitempty"`
}

// uploadResponse lists the results in the order the workouts were sent.
type uploadResponse struct {
	Results []uploadResult `json:"results"`
}

// programRequest is the JSON of PUT /me/programs/{id}. The ID is in the URL.
type programRequest struct {
	Name      string                    `json:"name"`
	Items     []workout.PlannedExercise `json:"items"`
	UpdatedAt int64                     `json:"updated_at"`
	Deleted   bool                      `json:"deleted"`
}

// programsResponse lists programs and tombstones.
type programsResponse struct {
	Items []workout.Program `json:"items"`
}

// toUploadResult converts the domain result res to its JSON shape.
func toUploadResult(res workout.UploadResult) uploadResult {
	out := uploadResult{ID: res.ID, Status: string(res.Status)}
	if res.Err != nil {
		out.Fields = []fieldError{{Field: res.Err.Field, Message: res.Err.Message}}
	}
	return out
}

// listWorkoutIDs handles GET /me/workouts/ids for the signed-in user u.
func (h *handlers) listWorkoutIDs(w http.ResponseWriter, r *http.Request, u auth.User) {
	ids, err := h.Training.WorkoutIDs(r.Context(), u.ID)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, workoutIDsResponse{IDs: ids})
}

// getWorkouts handles GET /me/workouts?id=…&id=…. An unknown ID is left out,
// not a 404, so the answer says nothing about other users' IDs.
func (h *handlers) getWorkouts(w http.ResponseWriter, r *http.Request, u auth.User) {
	list, err := h.Training.Workouts(r.Context(), u.ID, r.URL.Query()["id"])
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, workoutsBody{Items: list})
}

// postWorkouts handles POST /me/workouts: 200 with one result per workout.
func (h *handlers) postWorkouts(w http.ResponseWriter, r *http.Request, u auth.User) {
	var req workoutsBody
	if err := decodeJSONLimit(w, r, &req, maxWorkoutsBytes); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	results, err := h.Training.Upload(r.Context(), u.ID, req.Items)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	out := make([]uploadResult, 0, len(results))
	for _, res := range results {
		out = append(out, toUploadResult(res))
	}
	writeJSON(w, http.StatusOK, uploadResponse{Results: out})
}

// listPrograms handles GET /me/programs, tombstones included.
func (h *handlers) listPrograms(w http.ResponseWriter, r *http.Request, u auth.User) {
	list, err := h.Training.Programs(r.Context(), u.ID)
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, programsResponse{Items: list})
}

// putProgram handles PUT /me/programs/{id}. It answers 200 with the copy that
// won, which is the stored one when the sent one is not newer.
func (h *handlers) putProgram(w http.ResponseWriter, r *http.Request, u auth.User) {
	var req programRequest
	if err := decodeJSONLimit(w, r, &req, maxProgramBytes); err != nil {
		respondError(w, r, h.log, err)
		return
	}
	p, err := h.Training.SaveProgram(r.Context(), u.ID, workout.Program{
		ID: r.PathValue("id"), Name: req.Name, Items: req.Items, UpdatedAt: req.UpdatedAt, Deleted: req.Deleted,
	})
	if err != nil {
		respondError(w, r, h.log, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}
