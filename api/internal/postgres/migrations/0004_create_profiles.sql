-- One body profile per user. These are health data.
-- The CHECKs repeat the fixed bounds of package profile. The birth-year range
-- moves with the calendar, so only the domain checks it.
CREATE TABLE profiles (
    user_id        text COLLATE "C" PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    weight_kg      double precision NOT NULL CHECK (weight_kg BETWEEN 30 AND 300),
    height_cm      double precision NOT NULL CHECK (height_cm BETWEEN 120 AND 230),
    birth_year     integer NOT NULL,
    sex            text NOT NULL CHECK (sex IN ('male', 'female', 'unspecified')),
    activity_level smallint NOT NULL CHECK (activity_level BETWEEN 1 AND 5),
    goal           text NOT NULL CHECK (goal IN ('lose', 'maintain', 'gain')),
    -- Milliseconds since 1970, exactly as the device sent it, so "newer than"
    -- compares the same numbers on both sides.
    saved_at_ms    bigint NOT NULL CHECK (saved_at_ms > 0)
);
