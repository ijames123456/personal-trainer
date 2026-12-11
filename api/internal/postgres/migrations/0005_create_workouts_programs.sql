-- The training log of a user. These are personal data.
-- The key starts with user_id: two users may hold the same ID, so an upload can
-- never collide with, change or reveal another user's row.
CREATE TABLE workouts (
    user_id        text COLLATE "C" NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    id             text COLLATE "C" NOT NULL CHECK (id ~ '^w_[0-9a-f]{32}$'),
    started_at_ms  bigint NOT NULL CHECK (started_at_ms > 0),
    finished_at_ms bigint NOT NULL CHECK (finished_at_ms >= started_at_ms),
    -- The whole workout. It is written once and never edited, and the domain
    -- validates it, so entries and sets need no tables of their own.
    body           jsonb NOT NULL,
    PRIMARY KEY (user_id, id)
);

CREATE TABLE programs (
    user_id       text COLLATE "C" NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    id            text COLLATE "C" NOT NULL CHECK (id ~ '^p_[0-9a-f]{32}$'),
    -- A deleted program stays here as a tombstone without name and items.
    body          jsonb NOT NULL,
    updated_at_ms bigint NOT NULL CHECK (updated_at_ms > 0),
    PRIMARY KEY (user_id, id)
);
