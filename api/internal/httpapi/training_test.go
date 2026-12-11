package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

const (
	workoutID = "w_00000000000000000000000000000001"
	programID = "p_00000000000000000000000000000001"
	clientID  = "e_00000000000000000000000000000001"
)

// syntheticWorkout returns the JSON of a valid workout with the given reps.
func syntheticWorkout(reps string) string {
	return `{"id":"` + workoutID + `","started_at":1000,"finished_at":2000,"entries":[{` +
		`"key":"k_00000000000000000000000000000001","exercise_id":"` + clientID + `","exercise_name":"Squat",` +
		`"sets":[{"reps":` + reps + `,"weight_kg":60,"logged_at":1500}]}]}`
}

// syntheticProgram returns the JSON of a valid program saved at updatedAt.
func syntheticProgram(name, updatedAt string) string {
	return `{"name":"` + name + `","updated_at":` + updatedAt + `,"items":[{` +
		`"key":"k_00000000000000000000000000000001","exercise_id":"` + clientID + `","exercise_name":"Squat",` +
		`"target":{"sets":3,"reps_min":8,"reps_max":12}}]}`
}

// wantBody fails t unless rec is a 200 with exactly the JSON want.
func wantBody(t *testing.T, h http.Handler, cookie *http.Cookie, target, want string) {
	t.Helper()
	rec := sendAs(h, cookie, "GET", target, "")
	wantStatus(t, rec, http.StatusOK)
	if got := strings.TrimSpace(rec.Body.String()); got != want {
		t.Fatalf("%s: want %s, got %s", target, want, got)
	}
}

// uploadStatuses posts the workouts and returns the status of each.
func uploadStatuses(t *testing.T, h http.Handler, cookie *http.Cookie, workouts ...string) string {
	t.Helper()
	rec := sendAs(h, cookie, "POST", "/me/workouts", `{"items":[`+strings.Join(workouts, ",")+`]}`)
	wantStatus(t, rec, http.StatusOK)
	var res uploadResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatal(err)
	}
	statuses := make([]string, 0, len(res.Results))
	for _, r := range res.Results {
		statuses = append(statuses, r.Status)
	}
	return strings.Join(statuses, " ")
}

// TestTrainingNeedsSession checks every training route and exercise creation.
func TestTrainingNeedsSession(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	for _, route := range [][2]string{
		{"POST", "/exercises"},
		{"GET", "/me/workouts/ids"},
		{"GET", "/me/workouts?id=" + workoutID},
		{"POST", "/me/workouts"},
		{"GET", "/me/programs"},
		{"PUT", "/me/programs/" + programID},
	} {
		rec := sendAs(h, nil, route[0], route[1], `{}`)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%v: want 401, got %d", route, rec.Code)
		}
	}
}

// TestWorkoutSync uploads, repeats, contradicts and downloads, and checks that
// another account sees nothing.
func TestWorkoutSync(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann, bob := signUp(t, h, "ann"), signUp(t, h, "bob")

	got := uploadStatuses(t, h, ann, syntheticWorkout("8"), syntheticWorkout("8"), syntheticWorkout("9"), syntheticWorkout("0"))
	if got != "created exists conflict invalid" {
		t.Fatalf("unexpected statuses %q", got)
	}
	wantBody(t, h, ann, "/me/workouts/ids", `{"ids":["`+workoutID+`"]}`)
	wantBody(t, h, ann, "/me/workouts?id="+workoutID, `{"items":[`+syntheticWorkout("8")+`]}`)
	wantBody(t, h, bob, "/me/workouts/ids", `{"ids":[]}`)
	wantBody(t, h, bob, "/me/workouts?id="+workoutID, `{"items":[]}`)
}

// TestWorkoutUploadLimits checks the batch size, the body limit and unknown fields.
func TestWorkoutUploadLimits(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann := signUp(t, h, "ann")
	tooMany := `{"items":[` + strings.Repeat("{},", 20) + `{}]}`
	rec := sendAs(h, ann, "POST", "/me/workouts", tooMany)
	wantStatus(t, rec, http.StatusBadRequest)
	rec = sendAs(h, ann, "POST", "/me/workouts", `{"items":[],"pad":"`+strings.Repeat("a", maxWorkoutsBytes)+`"}`)
	wantStatus(t, rec, http.StatusRequestEntityTooLarge)
	rec = sendAs(h, ann, "POST", "/me/workouts", `{"items":[{"user_id":"u_x"}]}`)
	wantStatus(t, rec, http.StatusBadRequest)
}

// TestProgramSync checks the winner of two writes, a tombstone and isolation.
func TestProgramSync(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann, bob := signUp(t, h, "ann"), signUp(t, h, "bob")
	target := "/me/programs/" + programID

	wantStatus(t, sendAs(h, ann, "PUT", target, syntheticProgram("New", "20")), http.StatusOK)
	rec := sendAs(h, ann, "PUT", target, syntheticProgram("Old", "10"))
	wantStatus(t, rec, http.StatusOK)
	if !strings.Contains(rec.Body.String(), `"name":"New"`) {
		t.Fatalf("an older copy won: %s", rec.Body)
	}
	wantBody(t, h, bob, "/me/programs", `{"items":[]}`)

	wantStatus(t, sendAs(h, ann, "PUT", target, `{"updated_at":30,"deleted":true}`), http.StatusOK)
	wantBody(t, h, ann, "/me/programs", `{"items":[{"id":"`+programID+`","updated_at":30,"deleted":true}]}`)

	rec = sendAs(h, ann, "PUT", "/me/programs/nope", syntheticProgram("New", "20"))
	wantStatus(t, rec, http.StatusBadRequest)
}

// TestCreateExerciseWithClientID checks 201, then 200 for a repeat, then 409 for
// another content, which must not rename the exercise.
func TestCreateExerciseWithClientID(t *testing.T) {
	h, _ := newTestHandler(t, nil)
	ann, bob := signUp(t, h, "ann"), signUp(t, h, "bob")
	body := `{"id":"` + clientID + `","name":"Squat","group":"legs"}`

	wantStatus(t, sendAs(h, ann, "POST", "/exercises", body), http.StatusCreated)
	wantStatus(t, sendAs(h, ann, "POST", "/exercises", body), http.StatusOK)
	rec := sendAs(h, bob, "POST", "/exercises", strings.Replace(body, "Squat", "Renamed", 1))
	wantStatus(t, rec, http.StatusConflict)
	if d := decodeError(t, rec); d.Code != "conflict" || d.Field != "id" {
		t.Fatalf("unexpected error %+v", d)
	}
	wantBody(t, h, nil, "/exercises/"+clientID, `{"id":"`+clientID+`","name":"Squat","group":"legs"}`)
}

// TestDeleteAccountRemovesTraining checks that the memory store drops the data
// too; PostgreSQL does it by CASCADE.
func TestDeleteAccountRemovesTraining(t *testing.T) {
	deps := testDeps(nil)
	h, ann := handlerWithUser(t, deps)
	uploadStatuses(t, h, ann, syntheticWorkout("8"))
	var me userResponse
	if err := json.Unmarshal(sendAs(h, ann, "GET", "/me", "").Body.Bytes(), &me); err != nil {
		t.Fatal(err)
	}
	wantStatus(t, sendAs(h, ann, "POST", "/me/delete", `{"password":"`+testPassword+`"}`), http.StatusNoContent)
	ids, err := deps.Training.WorkoutIDs(t.Context(), me.ID)
	if err != nil || len(ids) != 0 {
		t.Fatalf("workouts outlived the account: %v %v", ids, err)
	}
}
