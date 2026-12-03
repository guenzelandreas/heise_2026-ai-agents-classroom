-- The complete schema for the session. The server runs this file on every start,
-- so every statement has to be safe to repeat.

CREATE TABLE IF NOT EXISTS practice_sessions (
  id                TEXT    NOT NULL PRIMARY KEY,  -- GUID
  user_id           TEXT    NOT NULL,              -- e-mail address of the owner
  date              TEXT    NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(date) = date),
  start_time        TEXT    NOT NULL CHECK (start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time <= '23:59'),
  duration_minutes  INTEGER NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
  performance_stars INTEGER NULL     CHECK (performance_stars BETWEEN 0 AND 5),
  fun_stars         INTEGER NULL     CHECK (fun_stars BETWEEN 0 AND 5),
  note              TEXT    NULL     CHECK (length(note) BETWEEN 1 AND 1000),
  UNIQUE (user_id, date, start_time)
) STRICT;

-- The UNIQUE constraint already indexes (user_id, date, start_time), which serves the
-- default sort order (newest first) and date filters. This index serves "sort by duration".
CREATE INDEX IF NOT EXISTS practice_sessions_user_duration
  ON practice_sessions (user_id, duration_minutes);
