-- "group" is a reserved word in SQL, so the column is muscle_group.
-- COLLATE "C" on id makes ORDER BY id compare raw bytes, the same order Go
-- uses for strings, so Postgres and MemoryRepository list in the same order.
-- The CHECK constraints repeat the domain rules (workout.Validate) as a second
-- line of defence; changing the list of groups later needs a new migration.
CREATE TABLE exercises (
    id           text COLLATE "C" PRIMARY KEY CHECK (id ~ '^e_[0-9a-f]{32}$'),
    name         text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    muscle_group text NOT NULL CHECK (muscle_group IN ('chest', 'back', 'legs', 'shoulders', 'arms', 'core'))
);
