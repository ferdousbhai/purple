DROP INDEX shared_patterns_station_fresh;
DROP INDEX shared_patterns_station_top;

ALTER TABLE shared_patterns RENAME COLUMN station TO mood;

CREATE INDEX shared_patterns_mood_fresh
  ON shared_patterns (mood, created_at DESC, id DESC)
  WHERE hidden = 0 AND mood IS NOT NULL;

CREATE INDEX shared_patterns_mood_top
  ON shared_patterns (mood, score DESC, likes DESC, created_at DESC, id DESC)
  WHERE hidden = 0 AND mood IS NOT NULL;
