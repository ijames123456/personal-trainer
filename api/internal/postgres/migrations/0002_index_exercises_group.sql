-- Serves ListByGroup: WHERE muscle_group = $1 ORDER BY id. The index is sorted
-- by (muscle_group, id), so Postgres can read matching rows already in order.
-- With only a few rows the planner may still choose a sequential scan; that is correct.
CREATE INDEX exercises_group_id_idx ON exercises (muscle_group, id);
