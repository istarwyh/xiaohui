CREATE TABLE IF NOT EXISTS intro_slots (
  starts_at INTEGER PRIMARY KEY,
  CHECK (starts_at > 0 AND starts_at % 900000 = 0)
) STRICT;

CREATE TABLE IF NOT EXISTS intro_bookings (
  starts_at INTEGER PRIMARY KEY REFERENCES intro_slots(starts_at),
  id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  topic TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER
) STRICT;
